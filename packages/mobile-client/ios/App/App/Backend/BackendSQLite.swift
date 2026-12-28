import Foundation
import JavaScriptCore
#if canImport(sqlite3)
import sqlite3 // bundled with the app (see the Podfile)
#else
import SQLite3 // the system's, for the host check on a Mac
#endif

// Tells sqlite to copy the text it is handed
private let sqliteTransient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

// Text read from sqlite, whole: a NUL inside it does not end it. Text
// without one, nearly all of it, takes the cheaper conversion.
private func jsText(_ context: JSContextRef, _ text: UnsafePointer<UInt8>, count: Int32) -> JSValueRef {
    return text.withMemoryRebound(to: CChar.self, capacity: Int(count) + 1) { chars in
        if strlen(chars) == Int(count) {
            return JS.string(context, utf8: chars)
        }
        return JS.string(context, String(decoding: UnsafeBufferPointer(start: text, count: Int(count)), as: UTF8.self))
    }
}

// Text handed to sqlite with its length, so that a NUL inside it is kept
private func withUTF8<T>(_ text: String, _ body: (UnsafePointer<CChar>, Int32) -> T) -> T {
    let chars = Array(text.utf8CString)
    return body(chars, Int32(chars.count - 1))
}

// Whole numbers are stored as integers, as the other engines do
private func wholeNumber(_ number: Double) -> Int64? {
    return number.rounded() == number && abs(number) < 9.007199254740992e15 ? Int64(number) : nil
}

// The system's sqlite3 as synchronous JavaScript functions (`sqlite` in
// packages/loot-core/src/platform/server/jsc/native.ts). The backend's
// database API is synchronous, which is why it could not use a bridge to
// native code from inside the web view; here it calls sqlite directly.
//
// Databases and statements are handed to JavaScript as numbers that are
// looked up again on every call, so a stale or made-up handle is an error
// instead of a crash. Only the backend thread calls in.
final class BackendSQLite {

    private var databases: [Int: OpaquePointer] = [:]
    private var statements: [Int: OpaquePointer] = [:]
    private var nextHandle = 1


    func install(_ context: JSContextRef, on host: JSObjectRef) {
        let sqlite = JSObjectMake(context, nil, nil)!
        JS.set(context, host, "sqlite", sqlite)

        JS.set(context, sqlite, "open", JS.function(context) { [unowned self] context, arguments in
            let opened = try Self.open(JS.toString(context, arguments[0]))
            return JS.number(context, Double(self.register(database: opened)))
        })

        JS.set(context, sqlite, "openBytes", JS.function(context) { [unowned self] context, arguments in
            let data = try JS.toData(context, arguments[0])
            let opened = try Self.open(":memory:")
            if !data.isEmpty {
                // sqlite takes ownership of the buffer, so it has to come
                // from its own allocator
                guard let buffer = sqlite3_malloc64(UInt64(data.count)) else {
                    sqlite3_close_v2(opened)
                    throw BackendError("Out of memory")
                }
                data.copyBytes(to: buffer.assumingMemoryBound(to: UInt8.self), count: data.count)
                let size = Int64(data.count)
                let flags = UInt32(SQLITE_DESERIALIZE_FREEONCLOSE | SQLITE_DESERIALIZE_RESIZEABLE)
                let result = sqlite3_deserialize(opened, "main", buffer.assumingMemoryBound(to: UInt8.self), size, size, flags)
                if result != SQLITE_OK {
                    sqlite3_close_v2(opened)
                    throw BackendError("Could not load the database from its bytes")
                }
            }
            return JS.number(context, Double(self.register(database: opened)))
        })

        JS.set(context, sqlite, "close", JS.function(context) { [unowned self] context, arguments in
            // Statements the backend still caches keep the connection alive
            // until they are finalized
            if let database = self.databases.removeValue(forKey: JS.toInt(context, arguments[0])) {
                sqlite3_close_v2(database)
            }
            return nil
        })

        JS.set(context, sqlite, "exec", JS.function(context) { [unowned self] context, arguments in
            let database = try self.database(context, arguments[0])
            if sqlite3_exec(database, JS.toString(context, arguments[1]), nil, nil, nil) != SQLITE_OK {
                throw BackendError(String(cString: sqlite3_errmsg(database)))
            }
            return nil
        })

        JS.set(context, sqlite, "prepare", JS.function(context) { [unowned self] context, arguments in
            let database = try self.database(context, arguments[0])
            var statement: OpaquePointer?
            guard sqlite3_prepare_v2(database, JS.toString(context, arguments[1]), -1, &statement, nil) == SQLITE_OK,
                  let prepared = statement else {
                throw BackendError(String(cString: sqlite3_errmsg(database)))
            }
            let handle = self.newHandle()
            self.statements[handle] = prepared
            return JS.number(context, Double(handle))
        })

        JS.set(context, sqlite, "finalize", JS.function(context) { [unowned self] context, arguments in
            if let statement = self.statements.removeValue(forKey: JS.toInt(context, arguments[0])) {
                sqlite3_finalize(statement)
            }
            return nil
        })

        JS.set(context, sqlite, "all", JS.function(context) { [unowned self] context, arguments in
            let statement = try self.statement(context, arguments[0])
            defer {
                sqlite3_reset(statement)
                sqlite3_clear_bindings(statement)
            }
            try Self.bind(context, statement, arguments[1])

            let columnCount = sqlite3_column_count(statement)
            var names: [JSStringRef] = []
            for column in 0..<columnCount {
                names.append(JSStringCreateWithUTF8CString(sqlite3_column_name(statement, column)))
            }
            defer { names.forEach(JSStringRelease) }

            // Rows go into the array as they are made, so the garbage
            // collector always sees them
            let rows = JSObjectMakeArray(context, 0, nil, nil)!
            var count: UInt32 = 0
            var result = sqlite3_step(statement)
            while result == SQLITE_ROW {
                let row = JSObjectMake(context, nil, nil)!
                for column in 0..<columnCount {
                    JSObjectSetProperty(context, row, names[Int(column)], Self.column(context, statement, column),
                                        JSPropertyAttributes(kJSPropertyAttributeNone), nil)
                }
                JSObjectSetPropertyAtIndex(context, rows, count, row, nil)
                count += 1
                result = sqlite3_step(statement)
            }
            if result != SQLITE_DONE {
                throw BackendError(String(cString: sqlite3_errmsg(sqlite3_db_handle(statement))))
            }
            return rows
        })

        JS.set(context, sqlite, "run", JS.function(context) { [unowned self] context, arguments in
            let statement = try self.statement(context, arguments[0])
            defer {
                sqlite3_reset(statement)
                sqlite3_clear_bindings(statement)
            }
            try Self.bind(context, statement, arguments[1])
            let database = sqlite3_db_handle(statement)
            let result = sqlite3_step(statement)
            if result != SQLITE_DONE && result != SQLITE_ROW {
                throw BackendError(String(cString: sqlite3_errmsg(database)))
            }
            return JS.number(context, Double(sqlite3_changes(database)))
        })

        JS.set(context, sqlite, "serialize", JS.function(context) { [unowned self] context, arguments in
            let database = try self.database(context, arguments[0])
            var size: Int64 = 0
            guard let bytes = sqlite3_serialize(database, "main", &size, 0) else {
                throw BackendError("Could not read the database into memory")
            }
            defer { sqlite3_free(bytes) }
            return JS.arrayBuffer(context, Data(bytes: bytes, count: Int(size)))
        })

        JS.set(context, sqlite, "defineFunction", JS.function(context) { [unowned self] context, arguments in
            let database = try self.database(context, arguments[0])
            guard let function = JSValueToObject(context, arguments[3], nil) else {
                throw BackendError("A SQL function needs a JavaScript function")
            }
            let box = UserFunction(context: JSContextGetGlobalContext(context), function: function)
            let result = sqlite3_create_function_v2(
                database, JS.toString(context, arguments[1]), Int32(JS.toInt(context, arguments[2])),
                SQLITE_UTF8 | SQLITE_DETERMINISTIC, Unmanaged.passRetained(box).toOpaque(),
                { sqliteContext, argumentCount, values in
                    let box = Unmanaged<UserFunction>.fromOpaque(sqlite3_user_data(sqliteContext)).takeUnretainedValue()
                    box.call(sqliteContext, argumentCount, values)
                },
                nil, nil,
                { pointer in
                    if let pointer = pointer {
                        Unmanaged<UserFunction>.fromOpaque(pointer).release()
                    }
                })
            if result != SQLITE_OK {
                throw BackendError(String(cString: sqlite3_errmsg(database)))
            }
            return nil
        })
    }

    private static func open(_ path: String) throws -> OpaquePointer {
        var database: OpaquePointer?
        let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE
        guard sqlite3_open_v2(path, &database, flags, nil) == SQLITE_OK, let opened = database else {
            let message = database.map { String(cString: sqlite3_errmsg($0)) } ?? "out of memory"
            sqlite3_close_v2(database)
            throw BackendError("Could not open the database: \(message)")
        }
        return opened
    }

    private func newHandle() -> Int {
        nextHandle += 1
        return nextHandle - 1
    }

    private func register(database: OpaquePointer) -> Int {
        let handle = newHandle()
        databases[handle] = database
        return handle
    }

    private func database(_ context: JSContextRef, _ value: JSValueRef) throws -> OpaquePointer {
        guard let database = databases[JS.toInt(context, value)] else {
            throw BackendError("The database is closed")
        }
        return database
    }

    private func statement(_ context: JSContextRef, _ value: JSValueRef) throws -> OpaquePointer {
        guard let statement = statements[JS.toInt(context, value)] else {
            throw BackendError("The statement was finalized")
        }
        return statement
    }

    private static let lengthKey = JSStringCreateWithUTF8CString("length")

    private static func bind(_ context: JSContextRef, _ statement: OpaquePointer, _ parameters: JSValueRef) throws {
        guard JSValueIsObject(context, parameters), let array = JSValueToObject(context, parameters, nil) else {
            return
        }
        let count = Int32(JSValueToNumber(context, JSObjectGetProperty(context, array, lengthKey, nil), nil))
        guard count > 0 else {
            return
        }
        for index in 0..<count {
            guard let value = JSObjectGetPropertyAtIndex(context, array, UInt32(index), nil) else {
                continue
            }
            let position = index + 1
            switch JSValueGetType(context, value) {
            case kJSTypeNumber:
                let number = JSValueToNumber(context, value, nil)
                if let whole = wholeNumber(number) {
                    sqlite3_bind_int64(statement, position, whole)
                } else {
                    sqlite3_bind_double(statement, position, number)
                }
            case kJSTypeString:
                withUTF8(JS.toString(context, value)) { sqlite3_bind_text(statement, position, $0, $1, sqliteTransient) }
            case kJSTypeNull, kJSTypeUndefined:
                sqlite3_bind_null(statement, position)
            default:
                throw BackendError("Only text, numbers and null can be bound to a statement")
            }
        }
    }

    private static func column(_ context: JSContextRef, _ statement: OpaquePointer, _ index: Int32) -> JSValueRef {
        switch sqlite3_column_type(statement, index) {
        case SQLITE_INTEGER:
            return JSValueMakeNumber(context, Double(sqlite3_column_int64(statement, index)))
        case SQLITE_FLOAT:
            return JSValueMakeNumber(context, sqlite3_column_double(statement, index))
        case SQLITE_TEXT:
            guard let text = sqlite3_column_text(statement, index) else {
                return JSValueMakeNull(context)
            }
            return jsText(context, text, count: sqlite3_column_bytes(statement, index))
        case SQLITE_BLOB:
            let length = Int(sqlite3_column_bytes(statement, index))
            guard length > 0, let bytes = sqlite3_column_blob(statement, index) else {
                return typedArray(context, Data())
            }
            return typedArray(context, Data(bytes: bytes, count: length))
        default:
            return JSValueMakeNull(context)
        }
    }

    // Blobs read as a Uint8Array, as they do from the other engines
    private static func typedArray(_ context: JSContextRef, _ data: Data) -> JSValueRef {
        guard let buffer = JSValueToObject(context, JS.arrayBuffer(context, data), nil) else {
            return JSValueMakeNull(context)
        }
        return JSObjectMakeTypedArrayWithArrayBuffer(context, kJSTypedArrayTypeUint8Array, buffer, nil)
    }
}

// A SQL function implemented in JavaScript, as the app's own are
private final class UserFunction {
    let context: JSGlobalContextRef
    let function: JSObjectRef

    init(context: JSGlobalContextRef, function: JSObjectRef) {
        self.context = context
        self.function = function
        JSValueProtect(context, function)
    }

    deinit {
        JSValueUnprotect(context, function)
    }

    func call(_ sqliteContext: OpaquePointer?, _ argumentCount: Int32, _ values: UnsafeMutablePointer<OpaquePointer?>?) {
        var arguments: [JSValueRef?] = []
        for index in 0..<Int(argumentCount) {
            let value = values?[index]
            switch sqlite3_value_type(value) {
            case SQLITE_NULL:
                arguments.append(JSValueMakeNull(context))
            case SQLITE_INTEGER, SQLITE_FLOAT:
                arguments.append(JSValueMakeNumber(context, sqlite3_value_double(value)))
            default:
                if let text = sqlite3_value_text(value) {
                    arguments.append(jsText(context, text, count: sqlite3_value_bytes(value)))
                } else {
                    arguments.append(JSValueMakeNull(context))
                }
            }
        }
        var exception: JSValueRef?
        let result = JSObjectCallAsFunction(context, function, nil, arguments.count, arguments, &exception)
        if let exception = exception {
            sqlite3_result_error(sqliteContext, JS.toString(context, exception), -1)
            return
        }
        guard let result = result else {
            sqlite3_result_null(sqliteContext)
            return
        }
        switch JSValueGetType(context, result) {
        case kJSTypeNumber:
            let number = JSValueToNumber(context, result, nil)
            if let whole = wholeNumber(number) {
                sqlite3_result_int64(sqliteContext, whole)
            } else {
                sqlite3_result_double(sqliteContext, number)
            }
        case kJSTypeBoolean:
            sqlite3_result_int(sqliteContext, JSValueToBoolean(context, result) ? 1 : 0)
        case kJSTypeString:
            withUTF8(JS.toString(context, result)) { sqlite3_result_text(sqliteContext, $0, $1, sqliteTransient) }
        default:
            sqlite3_result_null(sqliteContext)
        }
    }
}
