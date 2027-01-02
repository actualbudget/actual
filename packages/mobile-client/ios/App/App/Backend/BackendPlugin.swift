import Capacitor
import Foundation

// Where the backend keeps its files, and how it is started
enum BackendStorage {

    // Application Support is private to the app, included in device backups
    // and readable while the phone is locked (after its first unlock), which
    // a background sync needs.
    private static let root: URL = {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return support.appendingPathComponent("Backend")
    }()

    static let dataDir = root.appendingPathComponent("data")
    static let documentDir = root.appendingPathComponent("documents")

    // Nil when the app was built without the backend bundle
    static var paths: BackendRuntime.Paths? {
        guard let web = Bundle.main.url(forResource: "public", withExtension: nil) else {
            return nil
        }
        let script = web.appendingPathComponent("backend.jsc.js")
        guard FileManager.default.fileExists(atPath: script.path) else {
            return nil
        }
        return BackendRuntime.Paths(
            script: script,
            dataDir: dataDir,
            documentDir: documentDir,
            resourceDir: web.appendingPathComponent("data"))
    }

    // Starts the backend if it may run. Safe to call again.
    @discardableResult
    static func start() -> Bool {
        // Not before budgets an earlier version kept in the web view have
        // been moved over (temporary, see StorageMove)
        guard StorageMove.isDone, let paths = paths else {
            return false
        }
        do {
            for dir in [dataDir, documentDir] {
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            }
        } catch {
            return false
        }
        BackendRuntime.shared.start(paths)
        return true
    }
}

// The web view's connection to the backend (see BackendRuntime): the page
// sends the backend's messages through here and receives its replies as
// events. It lives in the app rather than in a pod, so it is registered by
// hand in MainViewController.
@objc(BackendPlugin)
class BackendPlugin: CAPPlugin, CAPBridgedPlugin {

    let identifier = "BackendPlugin"
    let jsName = "Backend"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        // Nobody waits for a message to be handed over
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnNone)
    ]

    override func load() {
        // Messages arrive on the backend thread; the main queue keeps their
        // order on the way to the page
        BackendRuntime.shared.addListener { [weak self] json in
            DispatchQueue.main.async {
                self?.notifyListeners("message", data: ["data": json])
            }
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        guard BackendStorage.start() else {
            call.reject("The backend could not be started")
            return
        }
        BackendRuntime.shared.whenLoaded { isLoaded in
            if isLoaded {
                call.resolve()
            } else {
                call.reject("The backend failed to load")
            }
        }
    }

    @objc func send(_ call: CAPPluginCall) {
        if let message = call.getString("message") {
            BackendRuntime.shared.send(message)
        }
    }

}
