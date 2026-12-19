package org.actualbudget;

import android.os.Bundle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    AppLock appLock;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins that come from packages register themselves; the ones
        // written in this app are added here.
        registerPlugin(ActualHapticsPlugin.class);
        registerPlugin(AppLockPlugin.class);
        registerPlugin(ServerCertificatePlugin.class);
        registerPlugin(ServerLoginPagePlugin.class);
        super.onCreate(savedInstanceState);
        // There is no bridge when the device has no web view to show the app in.
        if (getBridge() != null) {
            ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content), (view, insets) -> {
                // Reserve space for navigation buttons, but not the gesture bar.
                // Before Android 10, tappable element insets can also include the keyboard.
                Insets buttons = Insets.min(
                    insets.getInsets(WindowInsetsCompat.Type.navigationBars()),
                    insets.getInsets(WindowInsetsCompat.Type.tappableElement())
                );
                view.setPadding(buttons.left, 0, buttons.right, buttons.bottom);
                // Capacitor handles the remaining insets, including the keyboard.
                return insets.inset(buttons.left, 0, buttons.right, buttons.bottom);
            });
            appLock = new AppLock(this, getBridge().getWebView());
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        if (appLock != null) {
            appLock.onStart();
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (appLock != null) {
            appLock.onStop();
        }
    }
}
