package org.actualbudget;

import com.caoccao.javet.exceptions.JavetException;
import com.caoccao.javet.values.V8Value;
import com.caoccao.javet.values.reference.V8ValueFunction;
import com.caoccao.javet.values.reference.V8ValueObject;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

// sqlite as synchronous JavaScript functions (`sqlite` in
// packages/loot-core/src/platform/server/jsc/native.ts): the sqlite compiled
// into the app (src/main/cpp), on plain files in the app's storage. The
// backend's database API is synchronous, which is why it could not use a
// bridge to native code from inside the web view; here it calls sqlite
// directly.
//
// Parameters and rows cross as JSON text, which backend-host.js writes and
// reads. Databases and statements are handed to JavaScript as numbers that
// are looked up again on every call, so a stale or made-up handle is an
// error instead of a crash. Only the backend thread calls in.
final class BackendSQLite {

    static {
        System.loadLibrary("actualsqlite");
    }

    // `__actualSqlFunction` of backend-host.js, which runs the SQL functions
    // the backend writes in JavaScript
    static V8ValueFunction functionCaller;

    private static final Map<Integer, Long> databases = new HashMap<>();
    private static final Map<Integer, Long> statements = new HashMap<>();
    private static int nextHandle = 1;

    private static native long nativeOpen(byte[] path);
    private static native long nativeOpenBytes(byte[] data);
    private static native void nativeClose(long database);
    private static native void nativeExec(long database, byte[] sql);
    private static native long nativePrepare(long database, byte[] sql);
    private static native void nativeFinalize(long statement);
    private static native byte[] nativeAll(long statement, byte[] parameters);
    private static native int nativeRun(long statement, byte[] parameters);
    private static native byte[] nativeSerialize(long database);
    private static native void nativeDefineFunction(long database, byte[] name, int arity, int id);

    static void install(BackendRuntime runtime, V8ValueObject host) throws JavetException {
        try (V8ValueObject sqlite = runtime.object(host, "sqlite")) {
            runtime.define(sqlite, "open", arguments -> register(databases, nativeOpen(utf8(arguments[0]))));
            runtime.define(sqlite, "openBytes", arguments ->
                register(databases, nativeOpenBytes(BackendRuntime.bytes(arguments[0]))));
            runtime.define(sqlite, "close", arguments -> {
                Long database = databases.remove(handle(arguments[0]));
                if (database != null) {
                    nativeClose(database);
                }
                return null;
            });
            runtime.define(sqlite, "exec", arguments -> {
                nativeExec(database(arguments[0]), utf8(arguments[1]));
                return null;
            });
            runtime.define(sqlite, "prepare", arguments ->
                register(statements, nativePrepare(database(arguments[0]), utf8(arguments[1]))));
            runtime.define(sqlite, "finalize", arguments -> {
                Long statement = statements.remove(handle(arguments[0]));
                if (statement != null) {
                    nativeFinalize(statement);
                }
                return null;
            });
            runtime.define(sqlite, "all", arguments ->
                new String(nativeAll(statement(arguments[0]), utf8(arguments[1])), StandardCharsets.UTF_8));
            runtime.define(sqlite, "run", arguments -> nativeRun(statement(arguments[0]), utf8(arguments[1])));
            runtime.define(sqlite, "serialize", arguments -> nativeSerialize(database(arguments[0])));
            runtime.define(sqlite, "defineFunction", arguments -> {
                nativeDefineFunction(
                    database(arguments[0]), utf8(arguments[1]), handle(arguments[2]), handle(arguments[3]));
                return null;
            });
        }
    }

    // Called by sqlite, from native code, for a SQL function written in
    // JavaScript. Arguments and result are JSON; an error is "!" and its
    // message.
    @SuppressWarnings("unused")
    static byte[] callFunction(int id, byte[] arguments) {
        try {
            String result = functionCaller.callString(null, id, new String(arguments, StandardCharsets.UTF_8));
            return (result == null ? "null" : result).getBytes(StandardCharsets.UTF_8);
        } catch (Throwable error) {
            return ("!" + error.getMessage()).getBytes(StandardCharsets.UTF_8);
        }
    }

    private static int register(Map<Integer, Long> handles, long pointer) {
        handles.put(nextHandle, pointer);
        return nextHandle++;
    }

    private static int handle(V8Value value) {
        return (int) BackendRuntime.number(value);
    }

    private static long database(V8Value value) {
        return open(databases.get(handle(value)), "The database is closed");
    }

    private static long statement(V8Value value) {
        return open(statements.get(handle(value)), "The statement was finalized");
    }

    private static long open(Long pointer, String otherwise) {
        if (pointer == null) {
            throw new IllegalStateException(otherwise);
        }
        return pointer;
    }

    private static byte[] utf8(V8Value value) {
        return BackendRuntime.text(value).getBytes(StandardCharsets.UTF_8);
    }
}
