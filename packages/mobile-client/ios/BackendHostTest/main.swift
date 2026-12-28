import Foundation

// Checks the native backend host on a Mac, without a simulator: it runs the
// real backend bundle in JavaScriptCore on the same Swift sources the iOS
// app uses (ios/App/App/Backend), and has it create, query, close and
// reopen a budget on real files.
//
//   yarn workspace mobile-client test:backend-host
//
// Arguments: the backend bundle, and the folder holding default-db.sqlite
// and migrations.

setvbuf(stdout, nil, _IONBF, 0)

let arguments = CommandLine.arguments
guard arguments.count == 3 else {
    print("usage: backend-host-test <backend.jsc.js> <resource dir>")
    exit(2)
}

let root = FileManager.default.temporaryDirectory.appendingPathComponent("actual-backend-host-\(UUID().uuidString)")
let dataDir = root.appendingPathComponent("data")
let documentDir = root.appendingPathComponent("documents")
try FileManager.default.createDirectory(at: dataDir, withIntermediateDirectories: true)
try FileManager.default.createDirectory(at: documentDir, withIntermediateDirectories: true)

func fail(_ message: String) -> Never {
    print("FAIL: \(message)")
    exit(1)
}

let runtime = BackendRuntime.shared

// Waits for a backend method, failing the run if it takes too long
func call(_ name: String, _ args: Any? = nil, timeout: TimeInterval = 120) -> Any? {
    let done = DispatchSemaphore(value: 0)
    var outcome: Result<Any?, BackendError> = .failure(BackendError("no reply"))
    runtime.request(name, args) { result in
        outcome = result
        done.signal()
    }
    if done.wait(timeout: .now() + timeout) == .timedOut {
        fail("\(name) did not reply within \(Int(timeout)) s")
    }
    switch outcome {
    case .success(let value):
        return value
    case .failure(let error):
        fail("\(name) failed: \(error)")
    }
}

func expect(_ condition: Bool, _ what: String) {
    if !condition {
        fail(what)
    }
    print("ok: \(what)")
}

// The backend tells an attaching client that it is ready
let connected = DispatchSemaphore(value: 0)
let pushes = NSMutableArray()
runtime.addListener { json in
    if json == "{\"type\":\"connect\"}" {
        connected.signal()
    } else if json.hasPrefix("{\"type\":\"push\"") {
        pushes.add(json)
    }
}
runtime.start(BackendRuntime.Paths(
    script: URL(fileURLWithPath: arguments[1]),
    dataDir: dataDir,
    documentDir: documentDir,
    resourceDir: URL(fileURLWithPath: arguments[2])))
runtime.send("{\"type\":\"__client-attach\"}")
if connected.wait(timeout: .now() + 30) == .timedOut {
    fail("the backend did not start")
}
print("ok: the backend started and announced itself")

// A budget on real files, through native sqlite
_ = call("create-demo-budget")
// The demo budget has a fixed id and is left out of the list of budgets
let budgetId = "_demo-budget"
let budgetDir = documentDir.appendingPathComponent("Actual").appendingPathComponent(budgetId)
expect(FileManager.default.fileExists(atPath: budgetDir.appendingPathComponent("db.sqlite").path),
       "its database is a plain file in the documents folder")

func transactionCount() -> Int {
    let query: [String: Any] = [
        "table": "transactions", "tableOptions": [:], "filterExpressions": [], "selectExpressions": ["id"],
        "groupExpressions": [], "orderExpressions": [], "calculation": false, "rawMode": false,
        "withDead": false, "validateRefs": true, "limit": NSNull(), "offset": NSNull()
    ]
    let result = call("query", query) as? [String: Any]
    return (result?["data"] as? [Any])?.count ?? -1
}

let created = transactionCount()
expect(created > 100, "queries return the demo budget's transactions (\(created))")

// Unicode-aware search runs a SQL function implemented in JavaScript
let payees = call("payees-get") as? [[String: Any]] ?? []
expect(!payees.isEmpty, "payees are read")

// Text is stored whole, also past a NUL character
_ = call("payee-create", ["name": "A\u{0}B"])
let names = (call("payees-get") as? [[String: Any]] ?? []).compactMap { $0["name"] as? String }
expect(names.contains("A\u{0}B"), "text holding a NUL is stored whole")

// Closing and reopening reads everything back from disk
_ = call("close-budget")
_ = call("load-budget", ["id": budgetId])
expect(transactionCount() == created, "the budget reopens with the same transactions")

// Bytes survive the trip in both directions: a file handed to the backend…
let upload: [String: Any] = [
    "filename": "héllo.csv",
    "contents": ["$actualBytes": Data("Date,Amount\n2026-01-01,12.34\n".utf8).base64EncodedString()]
]
_ = call("upload-file-web", upload)
let uploaded = dataDir.appendingPathComponent("uploads").appendingPathComponent("héllo.csv")
expect((try? String(contentsOf: uploaded, encoding: .utf8)) == "Date,Amount\n2026-01-01,12.34\n",
       "an uploaded file arrives byte for byte")

// …and an export coming back
let exported = call("export-budget") as? [String: Any]
let exportedBytes = ((exported?["data"] as? [String: Any])?["$actualBytes"] as? String)
    .flatMap { Data(base64Encoded: $0) }
expect((exportedBytes?.count ?? 0) > 1000 && exportedBytes?.prefix(2) == Data("PK".utf8),
       "a budget export comes back as a zip file")

// Preferences persist in the data folder
_ = call("save-global-prefs", ["language": "en"])
expect(FileManager.default.fileExists(atPath: dataDir.appendingPathComponent("global-store.json").path),
       "global preferences are saved to a file")

// A network failure is reported, not thrown
let version = call("set-server-url", ["url": "https://localhost:1", "validate": true]) as? [String: Any]
expect(version?["error"] != nil, "an unreachable server is reported as an error")

// What a background task runs. This budget has no server to sync with.
let synced = call("sync-last-budget") as? [String: Any]
expect(synced?["status"] as? String == "no-budget", "a background sync without a server does nothing")

_ = call("close-budget")
try? FileManager.default.removeItem(at: root)
print("PASS")
exit(0)
