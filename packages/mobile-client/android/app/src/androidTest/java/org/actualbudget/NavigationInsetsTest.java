package org.actualbudget;

import static org.junit.Assert.assertEquals;

import android.graphics.Insets;
import android.graphics.Rect;
import android.view.View;
import android.view.WindowInsets;
import androidx.test.ext.junit.rules.ActivityScenarioRule;
import androidx.test.filters.SdkSuppress;
import org.junit.Rule;
import org.junit.Test;

public class NavigationInsetsTest {

    @Rule
    public ActivityScenarioRule<MainActivity> activity = new ActivityScenarioRule<>(MainActivity.class);

    @Test
    @SdkSuppress(maxSdkVersion = 28)
    public void webViewFillsTheSpaceAboveTheNavigationBar() {
        activity.getScenario().onActivity(main -> {
            View webView = main.getBridge().getWebView();
            Rect visibleFrame = new Rect();
            webView.getWindowVisibleDisplayFrame(visibleFrame);
            int[] location = new int[2];
            webView.getLocationOnScreen(location);
            assertEquals(visibleFrame.bottom, location[1] + webView.getHeight());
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
