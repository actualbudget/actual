package org.actualbudget;

import static org.junit.Assert.assertTrue;

import androidx.test.ext.junit.rules.ActivityScenarioRule;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.UiDevice;
import androidx.test.uiautomator.UiObject2;
import androidx.test.uiautomator.Until;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.Rule;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class AppLoadsTest {

    @Rule
    public ActivityScenarioRule<MainActivity> activity = new ActivityScenarioRule<>(MainActivity.class);

    // Launches the app, waits for the first screen of the web app to render
    // and creates a budget, which fails if the native shell, the web bundle
    // or the backend (which runs outside the web view) does not start.
    @Test
    public void appLoads() {
        UiDevice device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation());

        assertTrue("The welcome screen did not appear", device.wait(Until.hasObject(By.text("Start budgeting")), 120_000));
        // A tap can land before the page listens for it
        long deadline = System.currentTimeMillis() + 120_000;
        while (!device.hasObject(By.text("New budget")) && System.currentTimeMillis() < deadline) {
            UiObject2 start = device.findObject(By.text("Start budgeting"));
            if (start != null) {
                start.click();
            }
            device.wait(Until.hasObject(By.text("New budget")), 5_000);
        }
        assertTrue("The new budget form did not appear" + screen(device), device.hasObject(By.text("New budget")));
        // The form asks the backend for a name, and does nothing without one
        assertTrue(
            "The budget's name was not filled in" + screen(device),
            device.wait(Until.hasObject(By.clazz("android.widget.EditText").text(Pattern.compile("\\S.*"))), 60_000)
        );
        // On a small screen the button is below what is shown
        int width = device.getDisplayWidth();
        int height = device.getDisplayHeight();
        for (int swipes = 0; !device.hasObject(By.text("Create budget")) && swipes < 10; swipes++) {
            device.swipe(width / 2, height * 3 / 4, width / 2, height / 4, 20);
        }
        assertTrue("The button to create the budget was not found" + screen(device), device.hasObject(By.text("Create budget")));
        device.findObject(By.text("Create budget")).click();
        assertTrue(
            "The new budget did not open" + screen(device),
            device.wait(Until.hasObject(By.text("Usual Expenses")), 120_000)
        );
    }

    // What the screen shows, for a failure on a machine nobody can look at
    private static String screen(UiDevice device) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            device.dumpWindowHierarchy(out);
        } catch (IOException e) {
            return "";
        }
        StringBuilder texts = new StringBuilder(". On screen:");
        Matcher text = Pattern.compile(" text=\"([^\"]+)\"").matcher(out.toString());
        while (text.find()) {
            texts.append(" [").append(text.group(1)).append("]");
        }
        return texts.toString();
    }
}
