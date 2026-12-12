package org.actualbudget;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.net.http.SslCertificate;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.webkit.SslErrorHandler;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.cert.CertificateEncodingException;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

// Lets the app reach a sync server over https when its certificate is
// self-signed (or otherwise not trusted by the device). A browser offers to
// continue anyway for such a certificate; a web view fails the request instead.
//
// Loopback hosts are always trusted: those connections never leave the device,
// so there is no network path for anyone to intercept.
//
// For any other host the certificate is refused until the user accepts it on
// the "connect to a server" screen, which shows them its fingerprint (see
// ServerCertificatePlugin). Only that exact certificate is then accepted, and
// only for that host and port: a different certificate there is refused again
// until the user accepts it too. Certificates the device already trusts never
// reach this code.
public class ServerCertificates {

    private static final String PREFERENCES = "trustedServerCertificates";

    // An IPv6 host keeps its brackets when it is read out of a URL.
    private static final Set<String> LOOPBACK_HOSTS = new HashSet<>(Arrays.asList("localhost", "127.0.0.1", "::1", "[::1]"));

    private final SharedPreferences trusted;
    private final WebView webView;

    // The fingerprint of the certificate last refused for each "host:port".
    // Written on the main thread, read from plugin calls.
    private final Map<String, String> rejected = new ConcurrentHashMap<>();

    public ServerCertificates(Context context, Bridge bridge) {
        trusted = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        webView = bridge.getWebView();
        bridge.setWebViewClient(
            new BridgeWebViewClient(bridge) {
                @Override
                public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                    if (isTrusted(error)) {
                        handler.proceed();
                        // The web view remembers this approval for the host
                        // and certificate, whatever the port, and would stop
                        // asking. Forgetting it keeps every connection coming
                        // back here, where the port is checked too.
                        view.clearSslPreferences();
                    } else {
                        handler.cancel();
                    }
                }
            }
        );
    }

    // The fingerprint of the certificate that was last refused for the server
    // at "url", or null if none was.
    public String rejectedFingerprint(String url) {
        String server = serverKey(url);
        return server == null ? null : rejected.get(server);
    }

    // Only a certificate the server actually presented can be trusted, so the
    // fingerprint has to be the one that was refused.
    public boolean trust(String url, String fingerprint) {
        String server = serverKey(url);
        if (server == null || fingerprint == null || !fingerprint.equals(rejected.get(server))) {
            return false;
        }
        trusted.edit().putString(server, fingerprint).apply();
        // It is no longer refused. A connection that still fails is then not
        // put down to the certificate again.
        rejected.remove(server, fingerprint);
        // The web view may remember that it refused this server.
        webView.post(webView::clearSslPreferences);
        return true;
    }

    private boolean isTrusted(SslError error) {
        if (isLoopback(error.getUrl())) {
            return true;
        }
        String server = serverKey(error.getUrl());
        String fingerprint = fingerprint(error.getCertificate());
        if (server == null || fingerprint == null) {
            return false;
        }
        if (fingerprint.equals(trusted.getString(server, null))) {
            rejected.remove(server, fingerprint);
            return true;
        }
        rejected.put(server, fingerprint);
        return false;
    }

    private static boolean isLoopback(String url) {
        String host = url == null ? null : Uri.parse(url).getHost();
        return host != null && LOOPBACK_HOSTS.contains(host.toLowerCase(Locale.ROOT));
    }

    private static String serverKey(String url) {
        if (url == null) {
            return null;
        }
        Uri uri = Uri.parse(url);
        String host = uri.getHost();
        if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null || host.isEmpty()) {
            return null;
        }
        int port = uri.getPort() == -1 ? 443 : uri.getPort();
        return host.toLowerCase(Locale.ROOT) + ":" + port;
    }

    // SHA-256 of the server's own (leaf) certificate, written the way
    // `openssl x509 -fingerprint -sha256` prints it.
    private static String fingerprint(SslCertificate certificate) {
        byte[] encoded = encoded(certificate);
        if (encoded == null) {
            return null;
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(encoded);
            StringBuilder fingerprint = new StringBuilder();
            for (byte b : digest) {
                if (fingerprint.length() > 0) {
                    fingerprint.append(':');
                }
                fingerprint.append(String.format(Locale.ROOT, "%02X", b));
            }
            return fingerprint.toString();
        } catch (NoSuchAlgorithmException e) {
            return null;
        }
    }

    private static byte[] encoded(SslCertificate certificate) {
        if (certificate == null) {
            return null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            X509Certificate x509 = certificate.getX509Certificate();
            try {
                return x509 == null ? null : x509.getEncoded();
            } catch (CertificateEncodingException e) {
                return null;
            }
        }
        // Older versions only give out the certificate through its saved state.
        Bundle state = SslCertificate.saveState(certificate);
        return state == null ? null : state.getByteArray("x509-certificate");
    }
}
