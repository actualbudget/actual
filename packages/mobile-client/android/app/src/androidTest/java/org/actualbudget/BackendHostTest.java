package org.actualbudget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import androidx.test.ext.junit.rules.ActivityScenarioRule;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.Rule;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class BackendHostTest {

    @Rule
    public ActivityScenarioRule<MainActivity> activity = new ActivityScenarioRule<>(MainActivity.class);

    // Runs backend-host-test.js in the backend, which checks what the app
    // gives it: sqlite, files, crypto and text encodings.
    @Test
    public void hostFunctionsWork() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        // On a first launch the backend starts once the page has found
        // nothing to move over from the web view
        long deadline = System.currentTimeMillis() + 120_000;
        while (!BackendPlugin.start(app) && System.currentTimeMillis() < deadline) {
            Thread.sleep(250);
        }
        CompletableFuture<Boolean> loaded = new CompletableFuture<>();
        BackendRuntime.shared.whenLoaded(loaded::complete);
        assertTrue("The backend did not load", loaded.get(120, TimeUnit.SECONDS));

        String script;
        try (InputStream in = InstrumentationRegistry.getInstrumentation().getContext().getAssets()
            .open("backend-host-test.js")) {
            script = new String(BackendRuntime.readAll(in), StandardCharsets.UTF_8);
        }
        CompletableFuture<String> result = new CompletableFuture<>();
        BackendRuntime.shared.evaluate(script, result::complete);
        assertEquals("ok", result.get(60, TimeUnit.SECONDS));
    }
}
