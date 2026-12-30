import Capacitor
import WebKit

// Lets the app use a sync server that sits behind a login page (forward
// auth): the user signs in to the page in a web view shown over the app
// ("open"), and the web app then hands its server requests to "request",
// which makes them with the cookies of that sign-in. The why is in the web
// app's platform/server/fetch/relay.ts (packages/loot-core).
//
// Web views and URLSession keep their cookies apart. The web view's store is
// the one that reliably outlives the app, so it is treated as the lasting
// one: its cookies are copied to URLSession when the app starts and whenever
// a page has loaded, and cookies set by a reply to "request" (a login page
// renewing its session) are written back to it.
//
// It lives in the app rather than in a pod, so it is registered by hand in
// MainViewController.
//
// ponytail: certificates the user chose to trust (ServerCertificatePlugin) are
// not honoured here; teach both the web view and the requests if someone runs
// a login page with a self-signed certificate.
@objc(ServerLoginPagePlugin)
class ServerLoginPagePlugin: CAPPlugin, CAPBridgedPlugin, WKNavigationDelegate, URLSessionTaskDelegate {

    let identifier = "ServerLoginPagePlugin"
    let jsName = "ServerLoginPage"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "close", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise)
    ]

    // Set while the login page is shown. Only used on the main thread.
    private var openCall: CAPPluginCall?

    private lazy var session: URLSession = {
        let configuration = URLSessionConfiguration.default
        // The default gives up after a minute without data, which is shorter
        // than the app's own long requests (waiting for a bank authorisation).
        configuration.timeoutIntervalForRequest = 600
        return URLSession(configuration: configuration, delegate: self, delegateQueue: nil)
    }()

    // The requests under way that "cancel" can stop, by their id.
    private var tasks: [String: URLSessionTask] = [:]
    private let tasksLock = NSLock()

    // Left once the cookies have been copied at start, which requests wait for.
    private let cookiesCopied = DispatchGroup()

    // In the cache, and where the web app puts the bodies of requests too.
    private let bodiesFolder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("ServerLoginPage")

    override func load() {
        // The web app deletes each file once it is done with it. What is left
        // was in use when the app was closed.
        try? FileManager.default.removeItem(at: bodiesFolder)
        cookiesCopied.enter()
        DispatchQueue.main.async {
            self.copyCookies { self.cookiesCopied.leave() }
        }
    }

    // Shows the page at "url" and resolves once it has been closed, by the
    // user or by "close". "pageLoaded" is sent each time a page finishes
    // loading, so that the web app can check whether the sign-in is done.
    @objc func open(_ call: CAPPluginCall) {
        guard let string = call.getString("url"), let url = URL(string: string) else {
            call.reject("\"url\" is required")
            return
        }
        DispatchQueue.main.async {
            guard self.openCall == nil, let presenter = self.bridge?.viewController else {
                call.reject("The login page cannot be shown")
                return
            }
            let webView = WKWebView(frame: .zero)
            webView.navigationDelegate = self
            let page = UIViewController()
            page.view = webView
            page.navigationItem.leftBarButtonItem = UIBarButtonItem(
                barButtonSystemItem: .cancel, target: self, action: #selector(self.dismissLoginPage))
            let navigation = UINavigationController(rootViewController: page)
            // Full screen, so that it cannot be swiped away unnoticed.
            navigation.modalPresentationStyle = .fullScreen
            self.openCall = call
            presenter.present(navigation, animated: true)
            webView.load(URLRequest(url: url))
        }
    }

    @objc func close(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.dismissLoginPage()
            call.resolve()
        }
    }

    @objc private func dismissLoginPage() {
        guard let call = openCall else {
            return
        }
        openCall = nil
        bridge?.viewController?.dismiss(animated: true) {
            self.copyCookies { call.resolve() }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        copyCookies { self.notifyListeners("pageLoaded", data: [:]) }
    }

    private func copyCookies(then done: @escaping () -> Void) {
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
            cookies.forEach { HTTPCookieStorage.shared.setCookie($0) }
            done()
        }
    }

    // Makes one request and resolves with its reply as it came: redirects are
    // not followed, since a redirect is how a login page shows itself. Bodies
    // are files in both directions, which keeps large ones out of memory.
    @objc func request(_ call: CAPPluginCall) {
        guard let string = call.getString("url"), let url = URL(string: string) else {
            call.reject("\"url\" is required")
            return
        }
        var request = URLRequest(url: url)
        request.httpMethod = call.getString("method") ?? "GET"
        for (name, value) in call.getObject("headers") ?? [:] {
            if let value = value as? String {
                request.setValue(value, forHTTPHeaderField: name)
            }
        }
        if let string = call.getString("bodyUri") {
            guard let bodyUrl = URL(string: string),
                  let body = try? Data(contentsOf: bodyUrl, options: .mappedIfSafe) else {
                call.reject("The body could not be read")
                return
            }
            request.httpBody = body
        }
        let id = call.getString("id")
        let task = session.downloadTask(with: request) { file, response, error in
            self.setTask(nil, for: id)
            // A reply that broke off midway comes with both headers and an error.
            guard error == nil, let file = file, let response = response as? HTTPURLResponse else {
                call.reject("The request failed", nil, error)
                return
            }
            // The file is gone once this returns.
            let bodyUrl = self.bodiesFolder.appendingPathComponent(UUID().uuidString)
            do {
                try FileManager.default.createDirectory(at: self.bodiesFolder, withIntermediateDirectories: true)
                try FileManager.default.moveItem(at: file, to: bodyUrl)
            } catch {
                call.reject("The reply could not be saved", nil, error)
                return
            }
            var headers: [String: String] = [:]
            for (name, value) in response.allHeaderFields {
                if let name = name as? String, let value = value as? String {
                    headers[name] = value
                }
            }
            let cookies = HTTPCookie.cookies(withResponseHeaderFields: headers, for: url)
            if !cookies.isEmpty {
                DispatchQueue.main.async {
                    cookies.forEach { WKWebsiteDataStore.default().httpCookieStore.setCookie($0) }
                }
            }
            call.resolve([
                "status": response.statusCode,
                "headers": headers,
                "bodyUri": bodyUrl.absoluteString
            ])
        }
        setTask(task, for: id)
        cookiesCopied.notify(queue: .global()) { task.resume() }
    }

    // Stops the request made with this "id", which then fails.
    @objc func cancel(_ call: CAPPluginCall) {
        if let id = call.getString("id") {
            tasksLock.lock()
            let task = tasks[id]
            tasksLock.unlock()
            task?.cancel()
        }
        call.resolve()
    }

    private func setTask(_ task: URLSessionTask?, for id: String?) {
        guard let id = id else {
            return
        }
        tasksLock.lock()
        tasks[id] = task
        tasksLock.unlock()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

}
