import Capacitor

// The bridge view controller named in Main.storyboard. Plugins that come from
// pods register themselves; the ones written in this app are added here.
class MainViewController: CAPBridgeViewController {

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppLockPlugin())
        bridge?.registerPluginInstance(LocalServerCertificatePlugin())
    }

}

// Lets the app reach a sync server on this device over https when its
// certificate is self-signed. Safari offers "visit this website" for such a
// certificate; a web view has no equivalent and fails the request instead.
// Only loopback hosts are trusted this way: those connections never leave the
// device, so there is no network path for anyone to intercept. Every other
// host still gets the system's normal certificate checks.
class LocalServerCertificatePlugin: CAPPlugin, CAPBridgedPlugin {

    let identifier = "LocalServerCertificatePlugin"
    let jsName = "LocalServerCertificate"
    let pluginMethods: [CAPPluginMethod] = []

    private static let loopbackHosts: Set<String> = ["localhost", "127.0.0.1", "::1"]

    override func handleWKWebViewURLAuthenticationChallenge(_ challenge: URLAuthenticationChallenge, completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) -> Bool {
        let space = challenge.protectionSpace
        guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              Self.loopbackHosts.contains(space.host.lowercased()),
              let trust = space.serverTrust else {
            return false
        }
        completionHandler(.useCredential, URLCredential(trust: trust))
        return true
    }

}
