import Capacitor
import CryptoKit
import Security

// The bridge view controller named in Main.storyboard. Plugins that come from
// pods register themselves; the ones written in this app are added here.
class MainViewController: CAPBridgeViewController {

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppLockPlugin())
        bridge?.registerPluginInstance(ServerCertificatePlugin())
        bridge?.registerPluginInstance(ServerLoginPagePlugin())
    }

}

// Lets the app reach a sync server over https when its certificate is
// self-signed (or otherwise not trusted by the device). Safari offers "visit
// this website" for such a certificate; a web view has no equivalent and fails
// the request instead.
//
// Loopback hosts are always trusted: those connections never leave the device,
// so there is no network path for anyone to intercept.
//
// For any other host the certificate is refused until the user accepts it on
// the "connect to a server" screen, which shows them its fingerprint. Only
// that exact certificate is then accepted, and only for that host and port: a
// different certificate there is refused again until the user accepts it too.
// Certificates the device already trusts never reach this code path.
@objc(ServerCertificatePlugin)
class ServerCertificatePlugin: CAPPlugin, CAPBridgedPlugin {

    let identifier = "ServerCertificatePlugin"
    let jsName = "ServerCertificate"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getRejectedCertificate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "trustCertificate", returnType: CAPPluginReturnPromise)
    ]

    private static let loopbackHosts: Set<String> = ["localhost", "127.0.0.1", "::1"]
    private static let trustedCertificatesKey = "trustedServerCertificates"

    // The fingerprint of the certificate refused for each "host:port", until
    // it is trusted or the server presents one that is accepted.
    // Written on the main thread, read from plugin calls.
    private var rejectedFingerprints: [String: String] = [:]
    private let lock = NSLock()

    private var trustedFingerprints: [String: String] {
        get { UserDefaults.standard.dictionary(forKey: Self.trustedCertificatesKey) as? [String: String] ?? [:] }
        set { UserDefaults.standard.set(newValue, forKey: Self.trustedCertificatesKey) }
    }

    override func handleWKWebViewURLAuthenticationChallenge(_ challenge: URLAuthenticationChallenge, completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) -> Bool {
        let space = challenge.protectionSpace
        guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              let trust = space.serverTrust else {
            return false
        }
        if Self.loopbackHosts.contains(space.host.lowercased()) {
            completionHandler(.useCredential, URLCredential(trust: trust))
            return true
        }
        let server = Self.serverKey(host: space.host, port: space.port)
        // Checking the certificate can wait on the network, so it is kept off
        // the main thread, which this is called on.
        DispatchQueue.global(qos: .userInitiated).async {
            // A certificate the device trusts gets the normal handling.
            let fingerprint = SecTrustEvaluateWithError(trust, nil) ? nil : Self.fingerprint(of: trust)
            let isAccepted = fingerprint != nil && self.trustedFingerprints[server] == fingerprint
            if isAccepted {
                // The credential carries this trust object back to the web
                // view's networking, which may check it again and would still
                // find the certificate untrusted. Marking the failures as
                // accepted, for this certificate only, makes that check pass.
                SecTrustSetExceptions(trust, SecTrustCopyExceptions(trust))
            }
            DispatchQueue.main.async {
                self.lock.lock()
                if !isAccepted, let fingerprint = fingerprint {
                    self.rejectedFingerprints[server] = fingerprint
                } else if isAccepted, self.rejectedFingerprints[server] == fingerprint {
                    self.rejectedFingerprints[server] = nil
                }
                self.lock.unlock()
                if isAccepted {
                    completionHandler(.useCredential, URLCredential(trust: trust))
                } else {
                    completionHandler(.performDefaultHandling, nil)
                }
            }
        }
        return true
    }

    // Resolves with the fingerprint of the certificate that was last refused
    // for the server at "url", or with nothing if none was.
    @objc func getRejectedCertificate(_ call: CAPPluginCall) {
        if let server = Self.serverKey(url: call.getString("url")),
           let fingerprint = rejectedFingerprint(for: server) {
            call.resolve(["fingerprint": fingerprint])
        } else {
            call.resolve([:])
        }
    }

    // Only a certificate the server actually presented can be trusted, so the
    // fingerprint has to be the one that was refused.
    @objc func trustCertificate(_ call: CAPPluginCall) {
        guard let server = Self.serverKey(url: call.getString("url")),
              let fingerprint = call.getString("fingerprint"),
              rejectedFingerprint(for: server) == fingerprint else {
            call.reject("The server did not present this certificate")
            return
        }
        trustedFingerprints[server] = fingerprint
        // It is no longer refused. A connection that still fails is then not
        // put down to the certificate again.
        lock.lock()
        if rejectedFingerprints[server] == fingerprint {
            rejectedFingerprints[server] = nil
        }
        lock.unlock()
        call.resolve()
    }

    private func rejectedFingerprint(for server: String) -> String? {
        lock.lock()
        defer { lock.unlock() }
        return rejectedFingerprints[server]
    }

    private static func serverKey(host: String, port: Int) -> String {
        return "\(host.lowercased()):\(port)"
    }

    private static func serverKey(url: String?) -> String? {
        guard let url = url, let components = URLComponents(string: url),
              components.scheme?.lowercased() == "https",
              let host = components.host, !host.isEmpty else {
            return nil
        }
        return serverKey(host: host, port: components.port ?? 443)
    }

    // SHA-256 of the server's own (leaf) certificate, written the way
    // `openssl x509 -fingerprint -sha256` prints it.
    private static func fingerprint(of trust: SecTrust) -> String? {
        guard let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
              let certificate = chain.first else {
            return nil
        }
        let data = SecCertificateCopyData(certificate) as Data
        return SHA256.hash(data: data).map { String(format: "%02X", $0) }.joined(separator: ":")
    }

}
