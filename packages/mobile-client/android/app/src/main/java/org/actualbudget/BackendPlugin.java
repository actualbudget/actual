package org.actualbudget;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.function.Consumer;

// The web view's connection to the backend (see BackendRuntime): the page
// sends the backend's messages through here and receives its replies as
// events. It lives in the app rather than in a package, so it is registered
// by hand in MainActivity.
@CapacitorPlugin(name = "Backend")
public class BackendPlugin extends Plugin {

    // Where the backend keeps its files: private to the app and included in
    // device backups
    static File dataDir(Context context) {
        return new File(context.getFilesDir(), "Backend/data");
    }

    static File documentDir(Context context) {
        return new File(context.getFilesDir(), "Backend/documents");
    }

    // Starts the backend if it may run. Safe to call again.
    static boolean start(Context context) {
        // Not before budgets an earlier version kept in the web view have
        // been moved over (temporary, see StorageMovePlugin)
        if (!StorageMovePlugin.isDone(context)) {
            return false;
        }
        File dataDir = dataDir(context);
        File documentDir = documentDir(context);
        for (File dir : new File[] { dataDir, documentDir }) {
            if (!dir.isDirectory() && !dir.mkdirs()) {
                return false;
            }
        }
        BackendRuntime.shared.start(context, dataDir, documentDir);
        return true;
    }

    private Consumer<String> listener;

    @Override
    public void load() {
        // Messages arrive on the backend thread; the main thread keeps
        // their order on the way to the page
        Handler main = new Handler(Looper.getMainLooper());
        listener = json -> main.post(() -> notifyListeners("message", new JSObject().put("data", json)));
        BackendRuntime.shared.setListener(listener);
    }

    // The backend outlives the web view, and would otherwise keep it alive
    @Override
    protected void handleOnDestroy() {
        BackendRuntime.shared.removeListener(listener);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!start(getContext())) {
            call.reject("The backend could not be started");
            return;
        }
        BackendRuntime.shared.whenLoaded(isLoaded -> {
            if (isLoaded) {
                call.resolve();
            } else {
                call.reject("The backend failed to load");
            }
        });
    }

    // Nobody waits for a message to be handed over
    @PluginMethod(returnType = PluginMethod.RETURN_NONE)
    public void send(PluginCall call) {
        String message = call.getString("message");
        if (message != null) {
            BackendRuntime.shared.send(message, null);
        }
    }
}
