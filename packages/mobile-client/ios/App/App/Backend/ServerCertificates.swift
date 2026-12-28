import CryptoKit
import Foundation
import Security

// Which servers the app may reach over https although the device does not
// trust their certificate (self-signed, usually). Requests come from two
// places, the web view and the backend's own network session, and both ask
// here, so a certificate the user accepted counts for either.
//
// Loopback hosts are always trusted: those connections never leave the
// device, so there is no network path for anyone to intercept.
//
// For any other host the certificate is refused until the user accepts it on
// the "connect to a server" screen, which shows them its fingerprint. Only
// that exact certificate is then accepted, and only for that host and port: a
// different certificate there is refused again until the user accepts it too.
enum ServerCertificates {

    private static let loopbackHosts: Set<String> = ["localhost", "127.0.0.1", "::1"]
    private static let trustedCertificatesKey = "trustedServerCertificates"

    // The fingerprint of the certificate refused for each "host:port", until
    // it is trusted or the server presents one that is accepted
    private static var rejectedFingerprints: [String: String] = [:]
    private static let lock = NSLock()

    private static var trustedFingerprints: [String: String] {
        get { UserDefaults.standard.dictionary(forKey: trustedCertificatesKey) as? [String: String] ?? [:] }
        set { UserDefaults.standard.set(newValue, forKey: trustedCertificatesKey) }
    }

    // The credential to answer a server's certificate with, or nil to let
    // the system decide: for a certificate the device trusts anyway, and for
    // one that is refused. Checking a certificate can wait on the network,
    // so keep this off the main thread.
    static func credential(for space: URLProtectionSpace) -> URLCredential? {
        guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              let trust = space.serverTrust else {
            return nil
        }
        if loopbackHosts.contains(space.host.lowercased()) {
            return URLCredential(trust: trust)
        }
        if SecTrustEvaluateWithError(trust, nil) {
            return nil
        }
        guard let fingerprint = fingerprint(of: trust) else {
            return nil
        }
        let server = serverKey(host: space.host, port: space.port)
        let isAccepted = trustedFingerprints[server] == fingerprint
        lock.lock()
        if !isAccepted {
            rejectedFingerprints[server] = fingerprint
        } else if rejectedFingerprints[server] == fingerprint {
            rejectedFingerprints[server] = nil
        }
        lock.unlock()
        guard isAccepted else {
            return nil
        }
        // The credential carries this trust object back to the caller's
        // networking, which may check it again and would still find the
        // certificate untrusted. Marking the failures as accepted, for this
        // certificate only, makes that check pass.
        SecTrustSetExceptions(trust, SecTrustCopyExceptions(trust))
        return URLCredential(trust: trust)
    }

    // The fingerprint of the certificate that was last refused for the
    // server at "url", if one was
    static func rejectedFingerprint(forURL url: String?) -> String? {
        guard let server = serverKey(url: url) else {
            return nil
        }
        lock.lock()
        defer { lock.unlock() }
        return rejectedFingerprints[server]
    }

    // Only a certificate the server actually presented can be trusted, so
    // the fingerprint has to be the one that was refused
    static func trust(fingerprint: String?, forURL url: String?) -> Bool {
        guard let server = serverKey(url: url), let fingerprint = fingerprint,
              rejectedFingerprint(forURL: url) == fingerprint else {
            return false
        }
        trustedFingerprints[server] = fingerprint
        // It is no longer refused. A connection that still fails is then not
        // put down to the certificate again.
        lock.lock()
        if rejectedFingerprints[server] == fingerprint {
            rejectedFingerprints[server] = nil
        }
        lock.unlock()
        return true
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
