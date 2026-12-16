package org.actualbudget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.graphics.Insets;
import android.view.View;
import android.view.WindowInsets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.test.ext.junit.rules.ActivityScenarioRule;
import androidx.test.filters.SdkSuppress;
import org.junit.Rule;
import org.junit.Test;

public class NavigationInsetsTest {

    @Rule
    public ActivityScenarioRule<MainActivity> activity = new ActivityScenarioRule<>(MainActivity.class);

    @Test
    public void webViewReservesNavigationSpaceAtMostOnce() {
        activity.getScenario().onActivity(main -> {
            View webView = main.getBridge().getWebView();
            WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(webView);
            int bar = insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
            int buttons = insets.getInsets(WindowInsetsCompat.Type.tappableElement()).bottom;
            int[] location = new int[2];
            webView.getLocationInWindow(location);
            int gap = main.getWindow().getDecorView().getHeight() - (location[1] + webView.getHeight());

            // Capacitor may inset the WebView or let it extend behind the gesture bar.
            // Tappable navigation buttons must always stay outside the WebView.
            assertTrue(
                "Gap below WebView: " + gap + ", navigation bar: " + bar + ", buttons: " + buttons,
                gap == bar || (buttons == 0 && gap == 0)
            );
        });
    }

    @Test
    @SdkSuppress(minSdkVersion = 30)
    public void navigationButtonsAndKeyboardShareTheBottomInset() {
        activity.getScenario().onActivity(main -> {
            View content = main.findViewById(android.R.id.content);
            WindowInsets buttons = new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.navigationBars() | WindowInsets.Type.tappableElement(),
                    Insets.of(0, 0, 0, 120))
                .setInsets(WindowInsets.Type.ime(), Insets.of(0, 0, 0, 800))
                .build();
            WindowInsets remaining = content.dispatchApplyWindowInsets(buttons);
            assertEquals(120, content.getPaddingBottom());
            assertEquals(0, remaining.getInsets(WindowInsets.Type.navigationBars()).bottom);
            assertEquals(680, remaining.getInsets(WindowInsets.Type.ime()).bottom);

            WindowInsets gestures = new WindowInsets.Builder()
                .setInsets(WindowInsets.Type.navigationBars(), Insets.of(0, 0, 0, 60))
                .build();
            content.dispatchApplyWindowInsets(gestures);
            assertEquals(0, content.getPaddingBottom());
        });
    }
}
