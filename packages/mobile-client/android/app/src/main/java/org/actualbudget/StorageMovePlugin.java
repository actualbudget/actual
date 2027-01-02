package org.actualbudget;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Temporary: the one-time move of budgets an earlier version of the app
// kept in the web view over to the native backend. The page does the move
// (packages/desktop-client/src/util/moveStorageToNativeBackend.ts, which
// lists everything to remove once nobody is left to move); this is where it
// writes the files and records that it is done.
@CapacitorPlugin(name = "StorageMove")
public class StorageMovePlugin extends Plugin {

    private static final String PREFERENCES = "backendStorage";
    private static final String DONE_KEY = "moved";

    // One step at a time, in the order asked for: a write left over from an
    // attempt the page abandoned then runs before the next attempt's reset,
    // never after it
    private static final ExecutorService steps = Executors.newSingleThreadExecutor();

    private interface Step {
        void run() throws Exception;
    }

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    // False until the move has finished. The backend is not started before
    // that: it would start empty, and the copy would then land under a
    // running backend.
    static boolean isDone(Context context) {
        return preferences(context).getBoolean(DONE_KEY, false);
    }

    // Runs a step unless the move has finished, which it then rejects
    private void step(PluginCall call, Step work) {
        steps.execute(() -> {
            if (isDone(getContext())) {
                call.reject("The storage has already been moved");
                return;
            }
            try {
                work.run();
                call.resolve();
            } catch (Exception e) {
                call.reject("The storage could not be changed", e);
            }
        });
    }

    @PluginMethod
    public void getState(PluginCall call) {
        // Behind a `finish` that is still waiting, so it is not answered early
        steps.execute(() -> call.resolve(new JSObject().put("isDone", isDone(getContext()))));
    }

    // Removes what an attempt that failed left behind, so that a budget
    // deleted since does not come back
    @PluginMethod
    public void reset(PluginCall call) {
        step(call, () -> removeAll(BackendPlugin.documentDir(getContext())));
    }

    // Writes one file of what the web view stored, or the next part of it:
    // a budget's, or the global preferences when no budget is named
    @PluginMethod
    public void importFile(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("data");
        String budgetId = call.getString("budgetId");
        if (!isPlainName(name) || text == null) {
            call.reject("\"name\" and \"data\" are required");
            return;
        }
        if (budgetId != null && !isPlainName(budgetId)) {
            call.reject("\"budgetId\" is not a budget's id");
            return;
        }
        boolean isAppended = call.getBoolean("append", false);
        byte[] contents;
        try {
            contents = Base64.decode(text, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("\"data\" is not base64");
            return;
        }
        // The backend keeps budgets in a folder of its own inside its
        // document folder
        File folder = budgetId == null
            ? BackendPlugin.dataDir(getContext())
            : new File(BackendPlugin.documentDir(getContext()), "Actual/" + budgetId);
        step(call, () -> {
            if (!folder.isDirectory() && !folder.mkdirs()) {
                throw new IOException("Could not create " + folder);
            }
            try (FileOutputStream out = new FileOutputStream(new File(folder, name), isAppended)) {
                out.write(contents);
                out.getFD().sync();
            }
        });
    }

    @PluginMethod
    public void finish(PluginCall call) {
        step(call, () -> {
            SharedPreferences preferences = preferences(getContext());
            if (!preferences.edit().putBoolean(DONE_KEY, true).commit()) {
                // A write that failed still changed the copy in memory
                preferences.edit().putBoolean(DONE_KEY, false).apply();
                throw new IOException("Could not record that the storage was moved");
            }
        });
    }

    private static void removeAll(File file) throws IOException {
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) {
                removeAll(child);
            }
        }
        if (file.exists() && !file.delete()) {
            throw new IOException("Could not remove " + file);
        }
    }

    // A single path component: the page names files, and must not be able
    // to name one outside the folder they belong in
    private static boolean isPlainName(String name) {
        return name != null && !name.isEmpty() && !name.equals(".") && !name.equals("..")
            && !name.contains("/") && !name.contains("\\");
    }
}
