import Foundation
import JavaScriptCore

// Runs the app's backend (loot-core) in a JavaScriptCore context of its own,
// outside the web view. The web view only draws the interface and talks to
// the backend through BackendPlugin; a background task can start the backend
// and sync with no web view at all.
//
// The backend is a bundle built along with the mobile web build
// (packages/loot-core/vite.jsc.config.mts). What it needs from the platform is installed on a global
// `__actualNative` object: see packages/loot-core/src/platform/server/jsc.
//
// All JavaScript runs on one thread, which belongs to this class. Messages
// are JSON text in both directions.
final class BackendRuntime {

    struct Paths {
        // The backend bundle
        let script: URL
        // Global preferences
        let dataDir: URL
        // Budgets; the backend adds a folder of its own inside
        let documentDir: URL
        // The bundled default database and migrations
        let resourceDir: URL
    }

    static let shared = BackendRuntime()

    private let thread = BackendThread()
    private var context: JSGlobalContextRef?
    private var receive: JSObjectRef?
    private var fireTimer: JSObjectRef?
    private let sqlite = BackendSQLite()
    private var timers: [Int: Timer] = [:]

    private let lock = NSLock()
    private var isStarted = false
    private var listeners: [(String) -> Void] = []
    private var pendingRequests: [String: (Result<Any?, BackendError>) -> Void] = [:]
    private var nextRequest = 1

    // Ids of requests made from native code, so their replies can be told
    // from the web view's
    private static let requestPrefix = "native-"

    // Starts the backend. Later calls do nothing: it lives as long as the
    // process.
    func start(_ paths: Paths) {
        lock.lock()
        let alreadyStarted = isStarted
        isStarted = true
        lock.unlock()
        if alreadyStarted {
            return
        }
        thread.start()
        thread.enqueue { [self] in
            boot(paths)
        }
    }

    // A message from a client, as JSON. A backend that failed to load
    // receives nothing: `ifNotLoaded` is called instead.
    func send(_ json: String, ifNotLoaded: (() -> Void)? = nil) {
        thread.enqueue { [self] in
            guard let context = context, let receive = receive else {
                ifNotLoaded?()
                return
            }
            JS.call(context, receive, [JS.string(context, json)])
        }
    }

    // Reports, on the backend thread, whether the backend bundle loaded,
    // once that has been tried
    func whenLoaded(_ completion: @escaping (Bool) -> Void) {
        thread.enqueue { [self] in
            completion(receive != nil)
        }
    }

    // Every message the backend posts, as JSON, on the backend thread
    func addListener(_ listener: @escaping (String) -> Void) {
        lock.lock()
        listeners.append(listener)
        lock.unlock()
    }

    // Calls a backend method from native code. The completion runs on the
    // backend thread with the method's result, as JSONSerialization reads it.
    func request(_ name: String, _ arguments: Any? = nil,
                 completion: @escaping (Result<Any?, BackendError>) -> Void) {
        lock.lock()
        let id = Self.requestPrefix + String(nextRequest)
        nextRequest += 1
        pendingRequests[id] = completion
        lock.unlock()

        var message: [String: Any] = ["id": id, "name": name, "catchErrors": true]
        if let arguments = arguments {
            message["args"] = arguments
        }
        guard let data = try? JSONSerialization.data(withJSONObject: message),
              let json = String(data: data, encoding: .utf8) else {
            finishRequest(id, .failure(BackendError("The request could not be encoded")))
            return
        }
        send(json) { [self] in
            finishRequest(id, .failure(BackendError("The backend did not start")))
        }
    }

    // MARK: - On the backend thread

    private func boot(_ paths: Paths) {
        guard let context = JSGlobalContextCreate(nil) else {
            return
        }
        self.context = context
        let global = JSContextGetGlobalObject(context)!
        let host = JSObjectMake(context, nil, nil)!
        JS.set(context, global, "__actualNative", host)

        JS.set(context, host, "dataDir", JS.string(context, paths.dataDir.path))
        JS.set(context, host, "documentDir", JS.string(context, paths.documentDir.path))
        JS.set(context, host, "resourceDir", JS.string(context, paths.resourceDir.path))

        JS.set(context, host, "post", JS.function(context) { [unowned self] context, arguments in
            let id = JSValueIsString(context, arguments[1]) ? JS.toString(context, arguments[1]) : nil
            self.dispatch(JS.toString(context, arguments[0]), replyingTo: id)
            return nil
        })
        JS.set(context, host, "setTimer", JS.function(context) { [unowned self] context, arguments in
            self.setTimer(JS.toInt(context, arguments[0]),
                          delay: JS.toDouble(context, arguments[1]) / 1000,
                          repeats: JSValueToBoolean(context, arguments[2]))
            return nil
        })
        JS.set(context, host, "clearTimer", JS.function(context) { [unowned self] context, arguments in
            self.timers.removeValue(forKey: JS.toInt(context, arguments[0]))?.invalidate()
            return nil
        })
        sqlite.install(context, on: host)
        BackendHost.install(context, on: host, runtime: self)

        guard let source = try? String(contentsOf: paths.script, encoding: .utf8) else {
            NSLog("[backend] the backend bundle is missing at %@", paths.script.path)
            return
        }
        let script = JSStringCreateWithCFString(source as CFString)
        let url = JSStringCreateWithCFString(paths.script.lastPathComponent as CFString)
        var exception: JSValueRef?
        JSEvaluateScript(context, script, nil, url, 1, &exception)
        JSStringRelease(script)
        JSStringRelease(url)
        if let exception = exception {
            NSLog("[backend] the backend bundle failed to load: %@", JS.describe(context, exception))
            return
        }

        receive = JSValueToObject(context, JS.get(context, global, "__actualReceive"), nil)
        fireTimer = JSValueToObject(context, JS.get(context, global, "__actualFireTimer"), nil)
        if let backend = JSValueToObject(context, JS.get(context, global, "backend"), nil),
           let start = JSValueToObject(context, JS.get(context, backend, "start"), nil) {
            JS.call(context, start, [])
        }
    }

    private func setTimer(_ id: Int, delay: TimeInterval, repeats: Bool) {
        // A repeating timer with no interval would never let the thread rest
        let interval = repeats ? max(delay, 0.001) : delay
        let timer = Timer(timeInterval: interval, repeats: repeats) { [unowned self] _ in
            if !repeats {
                self.timers.removeValue(forKey: id)
            }
            if let context = self.context, let fireTimer = self.fireTimer {
                JS.call(context, fireTimer, [JS.number(context, Double(id))])
            }
        }
        timers[id] = timer
        RunLoop.current.add(timer, forMode: .common)
    }

    // `id` is the id of the request a reply answers; the ones native code
    // made are finished here and never reach the web view
    private func dispatch(_ json: String, replyingTo id: String?) {
        if let id = id, id.hasPrefix(Self.requestPrefix) {
            finishRequest(id, Self.requestResult(from: json))
            return
        }
        lock.lock()
        let current = listeners
        lock.unlock()
        for listener in current {
            listener(json)
        }
    }

    private static func requestResult(from json: String) -> Result<Any?, BackendError> {
        guard let data = json.data(using: .utf8),
              let message = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return .failure(BackendError("The reply could not be read"))
        }
        // With `catchErrors` a method's own failure arrives inside the result
        let result = message["result"] as? [String: Any]
        if let error = result?["error"] ?? message["error"], !(error is NSNull) {
            return .failure(BackendError(String(describing: error)))
        }
        let value = result?["data"]
        return .success(value is NSNull ? nil : value)
    }

    private func finishRequest(_ id: String, _ result: Result<Any?, BackendError>) {
        lock.lock()
        let completion = pendingRequests.removeValue(forKey: id)
        lock.unlock()
        completion?(result)
    }

    // Runs a block on the backend thread: where native work that finished
    // elsewhere (a network request) hands its result back to JavaScript
    func perform(_ block: @escaping () -> Void) {
        thread.enqueue(block)
    }
}

// The thread JavaScript runs on. It has a run loop, for timers and for
// blocks handed over from other threads, and a deep stack: the backend's
// parsers recurse far beyond what a dispatch queue's 512 KB allows.
private final class BackendThread: Thread {

    private var runLoop: CFRunLoop?
    private let ready = NSCondition()

    override init() {
        super.init()
        name = "org.actualbudget.backend"
        stackSize = 16 << 20
        qualityOfService = .userInitiated
    }

    override func main() {
        ready.lock()
        runLoop = CFRunLoopGetCurrent()
        ready.broadcast()
        ready.unlock()
        // A run loop with nothing to wait on returns at once
        let keepAlive = Timer(timeInterval: .greatestFiniteMagnitude, repeats: false) { _ in }
        RunLoop.current.add(keepAlive, forMode: .common)
        while !isCancelled {
            CFRunLoopRunInMode(.defaultMode, .greatestFiniteMagnitude, false)
        }
    }

    func enqueue(_ block: @escaping () -> Void) {
        ready.lock()
        while runLoop == nil {
            ready.wait()
        }
        let runLoop = self.runLoop
        ready.unlock()
        CFRunLoopPerformBlock(runLoop, CFRunLoopMode.commonModes.rawValue, block)
        CFRunLoopWakeUp(runLoop)
    }
}
