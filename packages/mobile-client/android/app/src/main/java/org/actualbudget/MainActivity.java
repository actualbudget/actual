package org.actualbudget;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.Insets;
import androidx.core.graphics.drawable.IconCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Arrays;

public class MainActivity extends BridgeActivity {

    AppLock appLock;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins that come from packages register themselves; the ones
        // written in this app are added here.
        registerPlugin(ActualHapticsPlugin.class);
        registerPlugin(AppLockPlugin.class);
        registerPlugin(ServerCertificatePlugin.class);
        registerPlugin(BackendPlugin.class);
        registerPlugin(StorageMovePlugin.class);
        // While the page loads, so that the backend is ready sooner
        BackendPlugin.start(this);
        BackgroundSync.schedule(this);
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
            // Static launcher shortcuts clear the running task, including unsaved edits.
            ShortcutManagerCompat.setDynamicShortcuts(this, Arrays.asList(
                shortcut("transactions/new", R.string.shortcut_transaction, R.drawable.shortcut_transaction),
                shortcut("accounts", R.string.shortcut_accounts, R.drawable.shortcut_accounts),
                shortcut("reports", R.string.shortcut_reports, R.drawable.shortcut_reports)
            ));
        }
    }

    private ShortcutInfoCompat shortcut(String path, int label, int icon) {
        Uri url = Uri.parse("actualbudget://shortcut/" + path);
        return new ShortcutInfoCompat.Builder(this, path)
            .setShortLabel(getString(label))
            .setIcon(IconCompat.createWithResource(this, icon))
            .setIntent(new Intent(Intent.ACTION_VIEW, url, this, MainActivity.class))
            .build();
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
