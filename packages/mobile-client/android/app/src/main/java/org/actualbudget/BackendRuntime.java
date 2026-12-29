package org.actualbudget;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.SparseArray;
import androidx.annotation.VisibleForTesting;
import com.caoccao.javet.exceptions.JavetException;
import com.caoccao.javet.interop.V8Host;
import com.caoccao.javet.interop.V8Runtime;
import com.caoccao.javet.interop.callback.IJavetDirectCallable;
import com.caoccao.javet.interop.callback.JavetCallbackContext;
import com.caoccao.javet.interop.callback.JavetCallbackType;
import com.caoccao.javet.interop.options.V8RuntimeOptions;
import com.caoccao.javet.values.V8Value;
import com.caoccao.javet.values.primitive.V8ValueBoolean;
import com.caoccao.javet.values.primitive.V8ValueNumber;
import com.caoccao.javet.values.primitive.V8ValueString;
import com.caoccao.javet.values.reference.V8ValueArrayBuffer;
import com.caoccao.javet.values.reference.V8ValueFunction;
import com.caoccao.javet.values.reference.V8ValueGlobalObject;
import com.caoccao.javet.values.reference.V8ValueObject;
import com.caoccao.javet.values.reference.V8ValueTypedArray;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.function.Consumer;
import org.json.JSONException;
import org.json.JSONObject;

// Runs the app's backend (loot-core) natively, outside the web view, as the
// iOS app does (packages/mobile-client/ios/App/App/Backend). Android gives
// apps no JavaScript engine of their own, so the app brings V8 (the Javet
// library) and runs in it the same bundle iOS runs in JavaScriptCore:
// `backend.jsc.js`, built by packages/loot-core/vite.jsc.config.mts. What
// that bundle needs from the platform is on its `__actualNative` object,
// described in packages/loot-core/src/platform/server/jsc/native.ts.
//
// The backend has a thread of its own, the only one that touches V8. It
// outlives the web view, which is what lets BackgroundSync run it with no
// screen at all.
final class BackendRuntime {

    static final BackendRuntime shared = new BackendRuntime();

    static final String TAG = "ActualBackend";

    // Paths under this are not files: they are read from the APK's assets
    static final String ASSET_PREFIX = "/android_asset/";

    // The read-only folder of the web build's data files, inside the APK
    static final String RESOURCE_DIR = ASSET_PREFIX + "public/data";

    interface Reply {
        // On the backend thread. `error` is null when the method succeeded.
        void done(Object value, String error);
    }

    interface HostFunction {
        // Returns text, a number, a boolean, bytes or nothing
        Object call(V8Value[] arguments) throws Exception;
    }

    // Ids of requests made from native code, so their replies can be told
    // from the web view's
    private static final String REQUEST_PREFIX = "native-";

    private Handler handler;
    private V8Runtime v8;
    private V8ValueFunction receive;
    private V8ValueFunction fireTimer;
    private V8ValueFunction fetchDone;
    private final SparseArray<Runnable> timers = new SparseArray<>();

    private volatile Consumer<String> listener;
    private final Map<String, Reply> pendingRequests = new HashMap<>();
    private int nextRequest = 1;

    private BackendRuntime() {}

    // Starts the backend. Later calls do nothing: it lives as long as the
    // process.
    synchronized void start(Context context, File dataDir, File documentDir) {
        if (handler != null) {
            return;
        }
        Context app = context.getApplicationContext();
        CountDownLatch ready = new CountDownLatch(1);
        // V8 lets JavaScript use about 1 MB of stack, more than a thread
        // has to spare by default
        Thread thread = new Thread(
            null,
            () -> {
                Looper.prepare();
                handler = new Handler(Looper.myLooper());
                ready.countDown();
                Looper.loop();
            },
            "org.actualbudget.backend",
            4 << 20
        );
        thread.start();
        try {
            ready.await();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        handler.post(() -> boot(app, dataDir, documentDir));
    }

    // A message from a client, as JSON. A backend that failed to load
    // receives nothing: `ifNotLoaded` is called instead.
    void send(String json, Runnable ifNotLoaded) {
        perform(() -> {
            if (receive == null) {
                if (ifNotLoaded != null) {
                    ifNotLoaded.run();
                }
                return;
            }
            call(receive, json);
        });
    }

    // Reports, on the backend thread, whether the backend bundle loaded,
    // once that has been tried
    void whenLoaded(Consumer<Boolean> completion) {
        perform(() -> completion.accept(receive != null));
    }

    // Receives, on the backend thread, every message the backend posts for
    // the web view. There is one web view at a time, so a new listener
    // replaces the last.
    void setListener(Consumer<String> listener) {
        this.listener = listener;
    }

    // Unless a newer web view has taken over: an old one can be destroyed
    // after the next one loads
    void removeListener(Consumer<String> old) {
        if (listener == old) {
            listener = null;
        }
    }

    void request(String name, Reply reply) {
        String id;
        synchronized (pendingRequests) {
            id = REQUEST_PREFIX + nextRequest++;
            pendingRequests.put(id, reply);
        }
        String json;
        try {
            json = new JSONObject().put("id", id).put("name", name).put("catchErrors", true).toString();
        } catch (JSONException e) {
            finishRequest(id, null, "The request could not be encoded");
            return;
        }
        send(json, () -> finishRequest(id, null, "The backend did not start"));
    }

    // Runs a script in the backend's context and hands over what it
    // evaluates to, or the error it threw.
    @VisibleForTesting
    void evaluate(String source, Consumer<String> completion) {
        perform(() -> {
            try {
                completion.accept(v8.getExecutor(source).executeString());
            } catch (Throwable error) {
                completion.accept(String.valueOf(error.getMessage()));
            }
        });
    }

    // Runs a block on the backend thread: where native work that finished
    // elsewhere (a network request) hands its result back to JavaScript
    void perform(Runnable block) {
        Handler current;
        synchronized (this) {
            current = handler;
        }
        if (current != null) {
            current.post(block);
        }
    }

    // Tells JavaScript how a request made with `fetch` ended
    void finishFetch(Object... arguments) {
        if (fetchDone != null) {
            call(fetchDone, arguments);
        }
    }

    // ---- On the backend thread ----

    private void boot(Context context, File dataDir, File documentDir) {
        try {
            // Has to be said before V8 is first loaded
            V8RuntimeOptions.V8_FLAGS.setIcuDataFile(icuDataFile(context).getAbsolutePath());
            v8 = V8Host.getV8I18nInstance().createV8Runtime();
            V8ValueGlobalObject global = v8.getGlobalObject();
            try (V8ValueObject host = v8.createV8ValueObject()) {
                global.set("__actualNative", host);
                host.set("dataDir", dataDir.getAbsolutePath());
                host.set("documentDir", documentDir.getAbsolutePath());
                host.set("resourceDir", RESOURCE_DIR);

                define(host, "post", arguments -> {
                    dispatch(text(arguments[0]), arguments[1] instanceof V8ValueString ? text(arguments[1]) : null);
                    return null;
                });
                define(host, "setTimer", arguments -> {
                    setTimer((int) number(arguments[0]), (long) number(arguments[1]), flag(arguments[2]));
                    return null;
                });
                define(host, "clearTimer", arguments -> {
                    clearTimer((int) number(arguments[0]));
                    return null;
                });
                BackendSQLite.install(this, host);
                BackendHost.install(this, host, context);
            }

            run(context, "backend-host.js");
            run(context, "public/backend.jsc.js");

            BackendSQLite.functionCaller = global.get("__actualSqlFunction");
            fetchDone = global.get("__actualFetchDone");
            fireTimer = global.get("__actualFireTimer");
            V8ValueFunction loaded = global.get("__actualReceive");
            try (V8ValueObject backend = global.get("backend")) {
                backend.invokeVoid("start");
            }
            receive = loaded;
        } catch (Throwable error) {
            Log.e(TAG, "the backend bundle failed to load", error);
        }
    }

    private void run(Context context, String asset) throws IOException, JavetException {
        String source;
        try (InputStream in = context.getAssets().open(asset)) {
            source = new String(readAll(in), StandardCharsets.UTF_8);
        }
        v8.getExecutor(source).setResourceName(asset).executeVoid();
    }

    // V8 reads the data for number and date formatting from a file, which
    // an asset inside the APK is not
    private static File icuDataFile(Context context) throws Exception {
        File file = new File(context.getNoBackupFilesDir(), "icudtl.dat");
        long updated = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).lastUpdateTime;
        if (!file.exists() || file.lastModified() < updated) {
            try (InputStream in = context.getAssets().open("v8-icudtl.dat")) {
                BackendHost.replace(file.getPath(), out -> copy(in, out));
            }
        }
        return file;
    }

    private void call(V8ValueFunction function, Object... arguments) {
        try {
            function.callVoid(null, arguments);
        } catch (Throwable error) {
            Log.e(TAG, "a call into the backend failed", error);
        }
    }

    private void setTimer(int id, long delay, boolean repeats) {
        // A repeating timer with no interval would never let the thread rest
        long wait = repeats ? Math.max(delay, 1) : delay;
        Runnable timer = new Runnable() {
            @Override
            public void run() {
                if (repeats) {
                    handler.postDelayed(this, wait);
                } else {
                    timers.remove(id);
                }
                if (fireTimer != null) {
                    call(fireTimer, id);
                }
            }
        };
        timers.put(id, timer);
        handler.postDelayed(timer, wait);
    }

    private void clearTimer(int id) {
        Runnable timer = timers.get(id);
        if (timer != null) {
            timers.remove(id);
            handler.removeCallbacks(timer);
        }
    }

    // `id` is the id of the request a reply answers; the ones native code
    // made are finished here and never reach the web view
    private void dispatch(String json, String id) {
        if (id != null && id.startsWith(REQUEST_PREFIX)) {
            finishRequest(id, json);
            return;
        }
        Consumer<String> current = listener;
        if (current != null) {
            current.accept(json);
        }
    }

    private void finishRequest(String id, String json) {
        try {
            JSONObject message = new JSONObject(json);
            // With `catchErrors` a method's own failure arrives inside the
            // result
            JSONObject result = message.optJSONObject("result");
            Object error = result != null && !result.isNull("error") ? result.get("error") : message.opt("error");
            if (error != null && error != JSONObject.NULL) {
                finishRequest(id, null, String.valueOf(error));
            } else {
                finishRequest(id, result == null || result.isNull("data") ? null : result.get("data"), null);
            }
        } catch (JSONException e) {
            finishRequest(id, null, "The reply could not be read");
        }
    }

    private void finishRequest(String id, Object value, String error) {
        Reply reply;
        synchronized (pendingRequests) {
            reply = pendingRequests.remove(id);
        }
        if (reply != null) {
            reply.done(value, error);
        }
    }

    // ---- Values between Java and JavaScript ----

    void define(V8ValueObject target, String name, HostFunction function) throws JavetException {
        IJavetDirectCallable.NoThisAndResult<Exception> callable = arguments -> toV8(function.call(arguments));
        JavetCallbackContext context = new JavetCallbackContext(
            name, JavetCallbackType.DirectCallNoThisAndResult, callable);
        try (V8ValueFunction defined = v8.createV8ValueFunction(context)) {
            target.set(name, defined);
        }
    }

    V8ValueObject object(V8ValueObject parent, String name) throws JavetException {
        V8ValueObject created = v8.createV8ValueObject();
        parent.set(name, created);
        return created;
    }

    private V8Value toV8(Object value) throws JavetException {
        if (value == null) {
            return v8.createV8ValueUndefined();
        }
        if (value instanceof String) {
            return v8.createV8ValueString((String) value);
        }
        if (value instanceof Number) {
            return v8.createV8ValueDouble(((Number) value).doubleValue());
        }
        if (value instanceof Boolean) {
            return v8.createV8ValueBoolean((Boolean) value);
        }
        return arrayBuffer((byte[]) value);
    }

    V8ValueArrayBuffer arrayBuffer(byte[] bytes) throws JavetException {
        V8ValueArrayBuffer buffer = v8.createV8ValueArrayBuffer(bytes.length);
        if (bytes.length > 0) {
            buffer.fromBytes(bytes);
        }
        return buffer;
    }

    static String text(V8Value value) {
        return value instanceof V8ValueString ? ((V8ValueString) value).getValue() : String.valueOf(value);
    }

    static double number(V8Value value) {
        return value instanceof V8ValueNumber ? ((Number) ((V8ValueNumber<?>) value).getValue()).doubleValue() : Double.NaN;
    }

    static boolean flag(V8Value value) {
        return value instanceof V8ValueBoolean && ((V8ValueBoolean) value).getValue();
    }

    // The bytes of a typed array (only the part it shows) or array buffer
    static byte[] bytes(V8Value value) throws JavetException {
        if (value instanceof V8ValueTypedArray) {
            // Its own `toBytes` gives the whole buffer underneath
            V8ValueTypedArray array = (V8ValueTypedArray) value;
            byte[] part = new byte[array.getByteLength()];
            try (V8ValueArrayBuffer buffer = array.getBuffer()) {
                ByteBuffer whole = buffer.getByteBuffer();
                whole.position(array.getByteOffset());
                whole.get(part);
            }
            return part;
        }
        if (value instanceof V8ValueArrayBuffer) {
            return ((V8ValueArrayBuffer) value).toBytes();
        }
        throw new IllegalArgumentException("Expected bytes");
    }

    static byte[] textOrBytes(V8Value value) throws JavetException {
        return value instanceof V8ValueString ? text(value).getBytes(StandardCharsets.UTF_8) : bytes(value);
    }

    static byte[] readAll(InputStream in) throws IOException {
        // A file or an asset says how much there is, which saves regrowing
        ByteArrayOutputStream out = new ByteArrayOutputStream(Math.max(in.available(), 8192));
        copy(in, out);
        return out.toByteArray();
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[1 << 16];
        int read;
        while ((read = in.read(buffer)) != -1) {
            out.write(buffer, 0, read);
        }
    }
}
