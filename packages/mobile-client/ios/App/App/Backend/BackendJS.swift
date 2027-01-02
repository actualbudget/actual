import Foundation
import JavaScriptCore

// Small helpers over JavaScriptCore's C API, which the backend host uses
// instead of the Objective-C one: the sqlite functions run a hundred
// thousand times while a budget loads, and the C API reaches values without
// wrapping each one in an object.

struct BackendError: Error, CustomStringConvertible {
    let description: String
    init(_ description: String) {
        self.description = description
    }
}

// A native function as JavaScript sees it. Throwing becomes a JavaScript
// exception; returning nil becomes `undefined`.
typealias NativeFunction = (JSContextRef, [JSValueRef]) throws -> JSValueRef?

private final class FunctionBox {
    let call: NativeFunction
    init(_ call: @escaping NativeFunction) {
        self.call = call
    }
}

// One class for every native function: the Swift closure rides along as the
// object's private data, so closures can capture what they need even though
// the C API only takes plain function pointers.
private let nativeFunctionClass: JSClassRef = {
    var definition = kJSClassDefinitionEmpty
    definition.callAsFunction = { context, function, _, argumentCount, arguments, exception in
        guard let context = context, let function = function,
              let box = JSObjectGetPrivate(function) else {
            return nil
        }
        let call = Unmanaged<FunctionBox>.fromOpaque(box).takeUnretainedValue().call
        var values: [JSValueRef] = []
        values.reserveCapacity(argumentCount)
        for index in 0..<argumentCount {
            values.append(arguments![index]!)
        }
        do {
            return try call(context, values) ?? JSValueMakeUndefined(context)
        } catch {
            exception?.pointee = JS.error(context, String(describing: error))
            return JSValueMakeUndefined(context)
        }
    }
    definition.finalize = { function in
        if let function = function, let box = JSObjectGetPrivate(function) {
            Unmanaged<FunctionBox>.fromOpaque(box).release()
        }
    }
    return JSClassCreate(&definition)
}()

enum JS {

    static func function(_ context: JSContextRef, _ call: @escaping NativeFunction) -> JSObjectRef {
        return JSObjectMake(context, nativeFunctionClass, Unmanaged.passRetained(FunctionBox(call)).toOpaque())
    }

    static func set(_ context: JSContextRef, _ object: JSObjectRef, _ name: String, _ value: JSValueRef) {
        let key = JSStringCreateWithCFString(name as CFString)
        JSObjectSetProperty(context, object, key, value, JSPropertyAttributes(kJSPropertyAttributeNone), nil)
        JSStringRelease(key)
    }

    static func get(_ context: JSContextRef, _ object: JSObjectRef, _ name: String) -> JSValueRef {
        let key = JSStringCreateWithCFString(name as CFString)
        defer { JSStringRelease(key) }
        return JSObjectGetProperty(context, object, key, nil)
    }

    static func string(_ context: JSContextRef, _ text: String) -> JSValueRef {
        let string = JSStringCreateWithCFString(text as CFString)
        defer { JSStringRelease(string) }
        return JSValueMakeString(context, string)
    }

    static func string(_ context: JSContextRef, utf8 text: UnsafePointer<CChar>) -> JSValueRef {
        let string = JSStringCreateWithUTF8CString(text)
        defer { JSStringRelease(string) }
        return JSValueMakeString(context, string)
    }

    static func number(_ context: JSContextRef, _ value: Double) -> JSValueRef {
        return JSValueMakeNumber(context, value)
    }

    static func error(_ context: JSContextRef, _ message: String) -> JSValueRef {
        var argument: JSValueRef? = string(context, message)
        return JSObjectMakeError(context, 1, &argument, nil)
    }

    static func toString(_ context: JSContextRef, _ value: JSValueRef) -> String {
        guard let string = JSValueToStringCopy(context, value, nil) else {
            return ""
        }
        defer { JSStringRelease(string) }
        return JSStringCopyCFString(kCFAllocatorDefault, string) as String
    }

    static func toDouble(_ context: JSContextRef, _ value: JSValueRef) -> Double {
        return JSValueToNumber(context, value, nil)
    }

    static func toInt(_ context: JSContextRef, _ value: JSValueRef) -> Int {
        let number = JSValueToNumber(context, value, nil)
        return number.isFinite ? Int(number) : 0
    }

    static func isNullish(_ context: JSContextRef, _ value: JSValueRef) -> Bool {
        return JSValueIsNull(context, value) || JSValueIsUndefined(context, value)
    }

    // The bytes of an ArrayBuffer or of a typed array view, copied out
    static func toData(_ context: JSContextRef, _ value: JSValueRef) throws -> Data {
        guard JSValueIsObject(context, value), let object = JSValueToObject(context, value, nil) else {
            throw BackendError("Expected bytes")
        }
        var exception: JSValueRef?
        let type = JSValueGetTypedArrayType(context, value, &exception)
        if type == kJSTypedArrayTypeNone {
            throw BackendError("Expected bytes")
        }
        if type == kJSTypedArrayTypeArrayBuffer {
            let length = JSObjectGetArrayBufferByteLength(context, object, &exception)
            guard length > 0, let bytes = JSObjectGetArrayBufferBytesPtr(context, object, &exception) else {
                return Data()
            }
            return Data(bytes: bytes, count: length)
        }
        let length = JSObjectGetTypedArrayByteLength(context, object, &exception)
        let offset = JSObjectGetTypedArrayByteOffset(context, object, &exception)
        guard length > 0, let bytes = JSObjectGetTypedArrayBytesPtr(context, object, &exception) else {
            return Data()
        }
        return Data(bytes: bytes + offset, count: length)
    }

    // An ArrayBuffer holding a copy of the bytes
    static func arrayBuffer(_ context: JSContextRef, _ data: Data) -> JSValueRef {
        let count = data.count
        // Never a null pointer, which JavaScriptCore takes for a failure
        let bytes = UnsafeMutableRawPointer.allocate(byteCount: max(count, 1), alignment: 1)
        data.copyBytes(to: bytes.assumingMemoryBound(to: UInt8.self), count: count)
        return JSObjectMakeArrayBufferWithBytesNoCopy(context, bytes, count, { pointer, _ in
            pointer?.deallocate()
        }, nil, nil)
    }

    static func array(_ context: JSContextRef, _ values: [String]) -> JSValueRef {
        let items: [JSValueRef?] = values.map { string(context, $0) }
        return JSObjectMakeArray(context, items.count, items, nil)
    }

    // Calls a JavaScript function and reports what it threw, if anything
    @discardableResult
    static func call(_ context: JSContextRef, _ function: JSObjectRef, _ arguments: [JSValueRef]) -> JSValueRef? {
        var exception: JSValueRef?
        let values: [JSValueRef?] = arguments
        let result = JSObjectCallAsFunction(context, function, nil, values.count, values, &exception)
        if let exception = exception {
            NSLog("[backend] uncaught exception: %@", describe(context, exception))
        }
        return result
    }

    // An exception with its stack, where it has one
    static func describe(_ context: JSContextRef, _ exception: JSValueRef) -> String {
        var text = toString(context, exception)
        if JSValueIsObject(context, exception), let object = JSValueToObject(context, exception, nil) {
            let stack = get(context, object, "stack")
            if JSValueIsString(context, stack) {
                text += "\n" + toString(context, stack)
            }
        }
        return text
    }
}
