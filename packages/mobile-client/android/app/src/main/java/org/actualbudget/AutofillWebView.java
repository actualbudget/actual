package org.actualbudget;

import android.content.Context;
import android.os.Build;
import android.util.AttributeSet;
import android.view.ViewStructure;
import com.getcapacitor.CapacitorWebView;

/**
 * The app is served from https://localhost, which the WebView reports to
 * autofill services as the web domain. Password managers such as Bitwarden
 * then save and match credentials against "localhost" instead of the app.
 * Withholding the web domain makes them fall back to the app's package name.
 */
public class AutofillWebView extends CapacitorWebView {

    public AutofillWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    @Override
    public void onProvideAutofillVirtualStructure(ViewStructure structure, int flags) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            super.onProvideAutofillVirtualStructure(new DomainlessViewStructure(structure), flags);
        } else {
            super.onProvideAutofillVirtualStructure(structure, flags);
        }
    }
}
