import Capacitor

// The bridge view controller named in Main.storyboard. Plugins that come from
// pods register themselves; the ones written in this app are added here.
class MainViewController: CAPBridgeViewController {

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppLockPlugin())
        bridge?.registerPluginInstance(ServerCertificatePlugin())
        bridge?.registerPluginInstance(BackendPlugin())
        bridge?.registerPluginInstance(StorageMovePlugin())
    }

}

// Lets the web view reach a sync server over https when its certificate is
// self-signed (or otherwise not trusted by the device), and lets the web app
// ask the user to accept such a certificate. Safari offers "visit this
// website" for one; a web view has no equivalent and fails the request
// instead. The rules are in ServerCertificates, which the backend's own
// requests go through as well. Certificates the device already trusts never
// reach this code path.
@objc(ServerCertificatePlugin)
class ServerCertificatePlugin: CAPPlugin, CAPBridgedPlugin {

    let identifier = "ServerCertificatePlugin"
    let jsName = "ServerCertificate"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getRejectedCertificate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "trustCertificate", returnType: CAPPluginReturnPromise)
    ]

    override func handleWKWebViewURLAuthenticationChallenge(_ challenge: URLAuthenticationChallenge, completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) -> Bool {
        let space = challenge.protectionSpace
        guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust else {
            return false
        }
        // Checking the certificate can wait on the network, so it is kept off
        // the main thread, which this is called on.
        DispatchQueue.global(qos: .userInitiated).async {
            let credential = ServerCertificates.credential(for: space)
            DispatchQueue.main.async {
                if let credential = credential {
                    completionHandler(.useCredential, credential)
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
        if let fingerprint = ServerCertificates.rejectedFingerprint(forURL: call.getString("url")) {
            call.resolve(["fingerprint": fingerprint])
        } else {
            call.resolve([:])
        }
    }

    @objc func trustCertificate(_ call: CAPPluginCall) {
        if ServerCertificates.trust(fingerprint: call.getString("fingerprint"), forURL: call.getString("url")) {
            call.resolve()
        } else {
            call.reject("The server did not present this certificate")
        }
    }

}
