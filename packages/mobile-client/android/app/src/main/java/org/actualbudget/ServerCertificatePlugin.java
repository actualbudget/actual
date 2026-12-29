package org.actualbudget;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Lets the web app's "connect to a server" screen ask the user to trust a
// certificate the app refused (see ServerCertificates). It lives in the app
// rather than in a package, so it is registered by hand in MainActivity, which
// loads it before the web view makes its first request.
@CapacitorPlugin(name = "ServerCertificate")
public class ServerCertificatePlugin extends Plugin {

    private ServerCertificates certificates;

    @Override
    public void load() {
        certificates = new ServerCertificates(getContext(), getBridge());
    }

    // Resolves with the fingerprint of the certificate that was last refused
    // for the server at "url", or with nothing if none was.
    @PluginMethod
    public void getRejectedCertificate(PluginCall call) {
        JSObject result = new JSObject();
        String fingerprint = certificates.rejectedFingerprint(call.getString("url"));
        if (fingerprint != null) {
            result.put("fingerprint", fingerprint);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void trustCertificate(PluginCall call) {
        if (!certificates.trust(call.getString("url"), call.getString("fingerprint"))) {
            call.reject("The server did not present this certificate");
            return;
        }
        call.resolve();
    }
}
