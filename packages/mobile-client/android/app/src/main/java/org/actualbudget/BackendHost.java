package org.actualbudget;

import android.content.Context;
import android.content.res.AssetManager;
import android.os.SystemClock;
import android.system.ErrnoException;
import android.system.Os;
import android.util.Log;
import com.caoccao.javet.exceptions.JavetException;
import com.caoccao.javet.values.V8Value;
import com.caoccao.javet.values.reference.V8ValueArrayBuffer;
import com.caoccao.javet.values.reference.V8ValueObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

// What the backend needs from the platform besides sqlite: files, the
// network, crypto, text encodings, random numbers, a clock and a log. Each
// function serves an entry of `NativeHost` in
// packages/loot-core/src/platform/server/jsc/native.ts, some of them through
// backend-host.js.
final class BackendHost {

    private static final SecureRandom random = new SecureRandom();

    private BackendHost() {}

    static void install(BackendRuntime runtime, V8ValueObject host, Context context) throws JavetException {
        runtime.define(host, "log", arguments -> {
            Log.i(BackendRuntime.TAG, BackendRuntime.text(arguments[0]) + ": " + BackendRuntime.text(arguments[1]));
            return null;
        });
        runtime.define(host, "now", arguments -> SystemClock.elapsedRealtimeNanos() / 1e6);
        runtime.define(host, "randomBytes", arguments -> {
            byte[] bytes = new byte[Math.max((int) BackendRuntime.number(arguments[0]), 0)];
            random.nextBytes(bytes);
            return bytes;
        });
        runtime.define(host, "encodeText", arguments ->
            BackendRuntime.text(arguments[0]).getBytes(StandardCharsets.UTF_8));
        runtime.define(host, "decodeText", arguments -> decodeText(
            BackendRuntime.bytes(arguments[0]), BackendRuntime.text(arguments[1]), BackendRuntime.flag(arguments[2])));
        installFiles(runtime, host, context.getAssets());
        installCrypto(runtime, host);
        installFetch(runtime, host, context);
    }

    // ---- Files ----

    // The part of a path inside the APK's assets, which are not files: the
    // web build's data folder is read from there. Null for a real file.
    private static String asset(String path) {
        String prefix = BackendRuntime.ASSET_PREFIX;
        return path.startsWith(prefix) ? path.substring(prefix.length()) : null;
    }

    private static InputStream open(AssetManager assets, String path) throws IOException {
        String asset = asset(path);
        return asset == null ? new FileInputStream(path) : assets.open(asset);
    }

    private static boolean isDirectory(AssetManager assets, String path) throws IOException {
        String asset = asset(path);
        if (asset == null) {
            return new File(path).isDirectory();
        }
        String[] names = assets.list(asset);
        return names != null && names.length > 0;
    }

    private static void installFiles(BackendRuntime runtime, V8ValueObject host, AssetManager assets)
        throws JavetException {
        try (V8ValueObject files = runtime.object(host, "fs")) {
            runtime.define(files, "exists", arguments -> {
                String path = BackendRuntime.text(arguments[0]);
                if (asset(path) == null) {
                    return new File(path).exists();
                }
                if (isDirectory(assets, path)) {
                    return true;
                }
                try (InputStream in = open(assets, path)) {
                    return true;
                } catch (FileNotFoundException e) {
                    return false;
                }
            });
            runtime.define(files, "isDirectory", arguments ->
                isDirectory(assets, BackendRuntime.text(arguments[0])));
            runtime.define(files, "mkdir", arguments -> {
                File folder = new File(BackendRuntime.text(arguments[0]));
                if (!folder.isDirectory() && !folder.mkdirs()) {
                    throw new IOException("Could not create the folder: " + folder);
                }
                return null;
            });
            // As JSON; backend-host.js makes the array
            runtime.define(files, "listDir", arguments -> {
                String path = BackendRuntime.text(arguments[0]);
                String asset = asset(path);
                String[] names = asset == null ? new File(path).list() : assets.list(asset);
                if (names == null) {
                    throw new IOException("Could not list the folder: " + path);
                }
                return new JSONArray(names).toString();
            });
            runtime.define(files, "readText", arguments -> {
                try (InputStream in = open(assets, BackendRuntime.text(arguments[0]))) {
                    return new String(BackendRuntime.readAll(in), StandardCharsets.UTF_8);
                }
            });
            runtime.define(files, "readBytes", arguments -> {
                try (InputStream in = open(assets, BackendRuntime.text(arguments[0]))) {
                    return BackendRuntime.readAll(in);
                }
            });
            runtime.define(files, "write", arguments -> {
                byte[] contents = BackendRuntime.textOrBytes(arguments[1]);
                replace(BackendRuntime.text(arguments[0]), out -> out.write(contents));
                return null;
            });
            runtime.define(files, "copy", arguments -> {
                try (InputStream in = open(assets, BackendRuntime.text(arguments[0]))) {
                    replace(BackendRuntime.text(arguments[1]), out -> BackendRuntime.copy(in, out));
                }
                return null;
            });
            runtime.define(files, "remove", arguments -> {
                File file = new File(BackendRuntime.text(arguments[0]));
                // Only ever a file or an empty folder: the backend empties
                // a folder itself before removing it. A folder that is not
                // empty is not removed.
                if (!file.delete()) {
                    throw new IOException("Could not remove: " + file);
                }
                return null;
            });
            runtime.define(files, "modifiedTime", arguments -> {
                File file = new File(BackendRuntime.text(arguments[0]));
                if (!file.exists()) {
                    throw new FileNotFoundException(file.getPath());
                }
                return (double) file.lastModified();
            });
        }
    }

    interface Writer {
        void write(OutputStream out) throws IOException;
    }

    // Written beside the file and moved into place, so a write that is cut
    // short leaves the old contents
    static void replace(String path, Writer writer) throws IOException, ErrnoException {
        File partial = new File(path + ".partial");
        try (FileOutputStream out = new FileOutputStream(partial)) {
            writer.write(out);
            out.getFD().sync();
        }
        Os.rename(partial.getPath(), path);
    }

    // ---- Text ----

    // The labels the backend's importers ask for. As in a browser, "latin1"
    // and "iso-8859-1" mean windows-1252.
    private static final Map<String, String> ENCODINGS = new HashMap<>();

    static {
        for (String label : new String[] { "latin1", "iso-8859-1", "ascii", "us-ascii" }) {
            ENCODINGS.put(label, "windows-1252");
        }
        ENCODINGS.put("utf8", "UTF-8");
        ENCODINGS.put("utf-16", "UTF-16LE");
    }

    private static String decodeText(byte[] bytes, String label, boolean isFatal) throws CharacterCodingException {
        String name = label.trim().toLowerCase(Locale.ROOT);
        String known = ENCODINGS.get(name);
        Charset charset;
        try {
            charset = Charset.forName(known == null ? name : known);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unknown text encoding: " + label);
        }
        // Malformed bytes become replacement characters unless they are an
        // error
        CodingErrorAction action = isFatal ? CodingErrorAction.REPORT : CodingErrorAction.REPLACE;
        String text = charset.newDecoder()
            .onMalformedInput(action)
            .onUnmappableCharacter(action)
            .decode(ByteBuffer.wrap(bytes))
            .toString();
        // A byte order mark is not part of the text
        return text.startsWith("\uFEFF") ? text.substring(1) : text;
    }

    // ---- Crypto ----

    private static void installCrypto(BackendRuntime runtime, V8ValueObject host) throws JavetException {
        try (V8ValueObject crypto = runtime.object(host, "crypto")) {
            runtime.define(crypto, "pbkdf2Sha512", arguments -> pbkdf2Sha512(
                BackendRuntime.bytes(arguments[0]),
                BackendRuntime.bytes(arguments[1]),
                (int) BackendRuntime.number(arguments[2]),
                (int) BackendRuntime.number(arguments[3])));
            // The 16 byte tag follows the ciphertext, which is how Java
            // writes and reads it too
            runtime.define(crypto, "aesGcmEncrypt", arguments -> aesGcm(Cipher.ENCRYPT_MODE, arguments));
            runtime.define(crypto, "aesGcmDecrypt", arguments -> aesGcm(Cipher.DECRYPT_MODE, arguments));
        }
    }

    private static byte[] aesGcm(int mode, V8Value[] arguments) throws GeneralSecurityException, JavetException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(
            mode,
            new SecretKeySpec(BackendRuntime.bytes(arguments[0]), "AES"),
            new GCMParameterSpec(128, BackendRuntime.bytes(arguments[1])));
        return cipher.doFinal(BackendRuntime.bytes(arguments[2]));
    }

    // Java's own PBKDF2 takes a password as characters, not the bytes the
    // backend has, and has no SHA-512 variant before Android 8
    static byte[] pbkdf2Sha512(byte[] secret, byte[] salt, int iterations, int length)
        throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA512");
        // An empty secret is a valid one, though not to SecretKeySpec
        mac.init(new SecretKeySpec(secret.length == 0 ? new byte[1] : secret, "HmacSHA512"));
        byte[] key = new byte[length];
        for (int block = 1, offset = 0; offset < length; block++) {
            mac.update(salt);
            mac.update(new byte[] { (byte) (block >> 24), (byte) (block >> 16), (byte) (block >> 8), (byte) block });
            byte[] round = mac.doFinal();
            byte[] sum = round.clone();
            for (int i = 1; i < iterations; i++) {
                round = mac.doFinal(round);
                for (int b = 0; b < sum.length; b++) {
                    sum[b] ^= round[b];
                }
            }
            int count = Math.min(sum.length, length - offset);
            System.arraycopy(sum, 0, key, offset, count);
            offset += count;
        }
        return key;
    }

    // ---- Network ----

    private static final ExecutorService network = Executors.newCachedThreadPool();

    private static final class Request {
        volatile HttpURLConnection connection;
        volatile boolean isCancelled;
    }

    // Requests that have not ended, by the number backend-host.js gave
    // them. Only the backend thread reads or writes it.
    private static final Map<Integer, Request> requests = new HashMap<>();

    private static void installFetch(BackendRuntime runtime, V8ValueObject host, Context context)
        throws JavetException {
        runtime.define(host, "fetch", arguments -> {
            int id = (int) BackendRuntime.number(arguments[0]);
            String url = BackendRuntime.text(arguments[1]);
            String method = BackendRuntime.text(arguments[2]);
            JSONObject headers = new JSONObject(BackendRuntime.text(arguments[3]));
            byte[] body = arguments[4].isNullOrUndefined() ? null : BackendRuntime.textOrBytes(arguments[4]);
            boolean isManual = BackendRuntime.flag(arguments[5]);

            Request request = new Request();
            requests.put(id, request);
            network.execute(() -> {
                try {
                    HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
                    request.connection = connection;
                    if (request.isCancelled) {
                        connection.disconnect();
                        return;
                    }
                    if (connection instanceof HttpsURLConnection) {
                        ServerCertificates.accept((HttpsURLConnection) connection, context);
                    }
                    // A "manual" request gets the redirect itself as its
                    // response: that is how the backend notices a login
                    // page in front of the server
                    connection.setInstanceFollowRedirects(!isManual);
                    connection.setUseCaches(false);
                    connection.setConnectTimeout(60_000);
                    // Longer than the app's own long requests (a bank sync)
                    connection.setReadTimeout(600_000);
                    connection.setRequestMethod(method);
                    for (Iterator<String> names = headers.keys(); names.hasNext(); ) {
                        String name = names.next();
                        connection.setRequestProperty(name, headers.getString(name));
                    }
                    if (body != null) {
                        connection.setDoOutput(true);
                        connection.setFixedLengthStreamingMode(body.length);
                        try (OutputStream out = connection.getOutputStream()) {
                            out.write(body);
                        }
                    }
                    int status = connection.getResponseCode();
                    byte[] data;
                    try (InputStream in = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
                        data = in == null ? new byte[0] : BackendRuntime.readAll(in);
                    }
                    JSONObject received = new JSONObject();
                    for (Map.Entry<String, List<String>> header : connection.getHeaderFields().entrySet()) {
                        if (header.getKey() != null) {
                            received.put(header.getKey(), String.join(", ", header.getValue()));
                        }
                    }
                    String statusText = connection.getResponseMessage();
                    String finalUrl = connection.getURL().toString();
                    // A request cancelled meanwhile is dropped by backend-host.js
                    runtime.perform(() -> {
                        requests.remove(id);
                        try (V8ValueArrayBuffer buffer = runtime.arrayBuffer(data)) {
                            runtime.finishFetch(
                                id, null, status, statusText == null ? "" : statusText, finalUrl,
                                received.toString(), buffer);
                        } catch (JavetException e) {
                            runtime.finishFetch(id, "The response could not be read");
                        }
                    });
                } catch (Exception error) {
                    String message = error.getMessage() == null ? "The request failed" : error.getMessage();
                    runtime.perform(() -> {
                        requests.remove(id);
                        runtime.finishFetch(id, message);
                    });
                }
            });
            return null;
        });
        // Cancelling: backend-host.js then never calls the callback
        runtime.define(host, "cancelFetch", arguments -> {
            Request request = requests.remove((int) BackendRuntime.number(arguments[0]));
            if (request != null) {
                request.isCancelled = true;
                HttpURLConnection connection = request.connection;
                if (connection != null) {
                    network.execute(connection::disconnect);
                }
            }
            return null;
        });
    }
}
