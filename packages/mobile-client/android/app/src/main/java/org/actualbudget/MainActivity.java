package org.actualbudget;

import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    AppLock appLock;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins that come from packages register themselves; the ones
        // written in this app are added here.
        registerPlugin(AppLockPlugin.class);
        registerPlugin(ServerCertificatePlugin.class);
        super.onCreate(savedInstanceState);
        // There is no bridge when the device has no web view to show the app in.
        if (getBridge() != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                // On edge-to-edge displays, keep fixed web controls clear of the
                // navigation buttons without reserving space for gesture navigation.
                findViewById(android.R.id.content).setOnApplyWindowInsetsListener((view, insets) -> {
                    Insets buttons = insets.getInsets(WindowInsets.Type.tappableElement());
                    view.setPadding(buttons.left, 0, buttons.right, buttons.bottom);
                    // Capacitor handles the remaining insets, including the keyboard.
                    return insets.inset(buttons.left, 0, buttons.right, buttons.bottom);
                });
            }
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
