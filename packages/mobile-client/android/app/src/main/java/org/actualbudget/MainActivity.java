package org.actualbudget;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import java.util.Arrays;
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
        super.onCreate(savedInstanceState);
        // There is no bridge when the device has no web view to show the app in.
        if (getBridge() != null) {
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
