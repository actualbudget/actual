package org.actualbudget;

import android.app.Dialog;
import android.util.Base64;
import android.util.Base64OutputStream;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Lets the app use a sync server that sits behind a login page (forward
// auth): the user signs in to the page in a web view shown over the app
// ("open"), and the web app then hands its server requests to "request",
// which makes them with the cookies of that sign-in. The why is in the web
// app's platform/server/fetch/relay.ts (packages/loot-core).
//
// The cookies are shared without any code here: every web view in the app
// keeps them in the same store, and Capacitor makes that store the default
// one for HttpURLConnection (see CapacitorCookies).
//
// ponytail: certificates the user chose to trust (ServerCertificates) are not
// honoured here; teach both the web view and the requests if someone runs a
// login page with a self-signed certificate.
@CapacitorPlugin(name = "ServerLoginPage")
public class ServerLoginPagePlugin extends Plugin {

    private static final int CONNECT_TIMEOUT_MS = 30000;
    // Long enough for the slowest requests the app makes, as on iOS.
    private static final int READ_TIMEOUT_MS = 600000;

    // Capacitor runs every plugin call on one thread, which a slow request
    // would hold up.
    private final ExecutorService executor = Executors.newCachedThreadPool();

    // The requests under way that "cancel" can stop, by their id.
    private final Map<String, CancellableRequest> requests = new ConcurrentHashMap<>();

    private Dialog dialog;

    // Shows the page at "url" and resolves once it has been closed, by the
    // user or by "close". "pageLoaded" is sent each time a page finishes
    // loading, so that the web app can check whether the sign-in is done.
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url");
        if (url == null) {
            call.reject("\"url\" is required");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (dialog != null) {
                call.reject("The login page is already open");
                return;
            }
            WebView webView = new WebView(getActivity());
            webView.getSettings().setJavaScriptEnabled(true);
            webView.getSettings().setDomStorageEnabled(true);
            webView.setWebViewClient(
                new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String pageUrl) {
                        // Makes the cookies visible to "request" right away.
                        CookieManager.getInstance().flush();
                        notifyListeners("pageLoaded", new JSObject());
                    }
                }
            );

            Button cancel = new Button(getActivity());
            cancel.setText(android.R.string.cancel);

            LinearLayout layout = new LinearLayout(getActivity());
            layout.setOrientation(LinearLayout.VERTICAL);
            layout.setFitsSystemWindows(true);
            layout.addView(
                cancel,
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            );
            layout.addView(webView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

            dialog = new Dialog(getActivity(), android.R.style.Theme_DeviceDefault_DayNight) {
                @Override
                public void onBackPressed() {
                    if (webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        super.onBackPressed();
                    }
                }
            };
            // Without this the theme leaves an empty title bar above the page.
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
            dialog.setContentView(layout);
            dialog.setOnDismissListener((dismissed) -> {
                dialog = null;
                webView.destroy();
                call.resolve();
            });
            cancel.setOnClickListener((view) -> dialog.dismiss());
            dialog.show();
            webView.loadUrl(url);
        });
    }

    @PluginMethod
    public void close(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (dialog != null) {
                dialog.dismiss();
            }
            call.resolve();
        });
    }

    // Makes one request and resolves with its reply as it came: redirects are
    // not followed, since a redirect is how a login page shows itself. Bodies
    // are base64 in both directions.
    @PluginMethod
    public void request(PluginCall call) {
        String id = call.getString("id");
        CancellableRequest cancellable = new CancellableRequest();
        if (id != null) {
            requests.put(id, cancellable);
        }
        executor.execute(() -> {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(call.getString("url")).openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
                connection.setReadTimeout(READ_TIMEOUT_MS);
                connection.setRequestMethod(call.getString("method", "GET"));
                JSObject headers = call.getObject("headers", new JSObject());
                for (Iterator<String> names = headers.keys(); names.hasNext(); ) {
                    String name = names.next();
                    connection.setRequestProperty(name, headers.getString(name));
                }
                String body = call.getString("body");
                byte[] bytes = body == null ? null : Base64.decode(body, Base64.DEFAULT);
                if (bytes != null) {
                    connection.setDoOutput(true);
                    connection.setFixedLengthStreamingMode(bytes.length);
                }
                cancellable.connect(connection);
                if (bytes != null) {
                    try (OutputStream out = connection.getOutputStream()) {
                        out.write(bytes);
                    }
                }

                int status = connection.getResponseCode();
                // Encoded as it is read, so that a large body is not also
                // held in full as it came.
                ByteArrayOutputStream responseBody = new ByteArrayOutputStream();
                try (
                    OutputStream out = new Base64OutputStream(responseBody, Base64.NO_WRAP);
                    InputStream in = status >= 400 ? connection.getErrorStream() : connection.getInputStream()
                ) {
                    // An error reply without a body has no stream at all.
                    if (in != null) {
                        byte[] buffer = new byte[16384];
                        int read;
                        while ((read = in.read(buffer)) != -1) {
                            out.write(buffer, 0, read);
                        }
                    }
                }

                JSObject responseHeaders = new JSObject();
                for (Map.Entry<String, List<String>> header : connection.getHeaderFields().entrySet()) {
                    // The status line is listed under a null name.
                    if (header.getKey() != null) {
                        responseHeaders.put(header.getKey(), String.join(", ", header.getValue()));
                    }
                }

                JSObject response = new JSObject();
                response.put("status", status);
                response.put("headers", responseHeaders);
                response.put("body", responseBody.toString("US-ASCII"));
                call.resolve(response);
            } catch (Exception e) {
                call.reject("The request failed", e);
            } finally {
                if (id != null) {
                    requests.remove(id, cancellable);
                }
                if (connection != null) {
                    connection.disconnect();
                }
            }
        });
    }

    // Stops the request made with this "id", which then fails.
    @PluginMethod
    public void cancel(PluginCall call) {
        String id = call.getString("id");
        CancellableRequest cancellable = id == null ? null : requests.get(id);
        if (cancellable != null) {
            executor.execute(cancellable::cancel);
        }
        call.resolve();
    }

    private static class CancellableRequest {

        private HttpURLConnection connection;
        private volatile boolean isCancelled = false;

        // A connection that is not open yet cannot be stopped, so "cancel"
        // waits for that. The request itself is only sent after.
        synchronized void connect(HttpURLConnection connection) throws IOException {
            if (!isCancelled) {
                connection.connect();
            }
            if (isCancelled) {
                throw new IOException("The request was cancelled");
            }
            this.connection = connection;
        }

        void cancel() {
            isCancelled = true;
            synchronized (this) {
                if (connection != null) {
                    connection.disconnect();
                }
            }
        }
    }
}
