package org.actualbudget;

import static org.junit.Assert.assertTrue;

import androidx.test.ext.junit.rules.ActivityScenarioRule;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.UiDevice;
import androidx.test.uiautomator.Until;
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

        assertTrue(
            "The welcome screen did not appear",
            device.wait(Until.hasObject(By.text("Start budgeting")), 120_000)
        );
        device.findObject(By.text("Start budgeting")).click();
        assertTrue(
            "The new budget form did not appear",
            device.wait(Until.hasObject(By.text("Create budget")), 30_000)
        );
        device.findObject(By.text("Create budget")).click();
        assertTrue(
            "The new budget did not open",
            device.wait(Until.hasObject(By.text("Usual Expenses")), 60_000)
        );
    }
}
