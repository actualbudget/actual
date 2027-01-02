import Capacitor
import Foundation

// Temporary: the one-time move of budgets an earlier version of the app
// kept in the web view over to the native backend. The page does the move
// (packages/desktop-client/src/util/moveStorageToNativeBackend.ts, which
// lists everything to remove once nobody is left to move); this is where it
// writes the files and records that it is done.
enum StorageMove {

    private static let doneKey = "backendStorageMoved"

    // False until the move has finished. The backend is not started before
    // that: it would start empty, and the copy would then land under a
    // running backend.
    static var isDone: Bool {
        get { UserDefaults.standard.bool(forKey: doneKey) }
        set { UserDefaults.standard.set(newValue, forKey: doneKey) }
    }
}

@objc(StorageMovePlugin)
class StorageMovePlugin: CAPPlugin, CAPBridgedPlugin {

    let identifier = "StorageMovePlugin"
    let jsName = "StorageMove"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reset", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "importFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise)
    ]

    // One step at a time, in the order asked for: a write left over from an
    // attempt the page abandoned then runs before the next attempt's reset,
    // never after it
    private let steps = DispatchQueue(label: "org.actualbudget.storage-move")

    // Runs a step unless the move has finished, which it then rejects
    private func step(_ call: CAPPluginCall, _ work: @escaping () throws -> Void) {
        steps.async {
            guard !StorageMove.isDone else {
                call.reject("The storage has already been moved")
                return
            }
            do {
                try work()
                call.resolve()
            } catch {
                call.reject("The storage could not be changed", nil, error)
            }
        }
    }

    @objc func getState(_ call: CAPPluginCall) {
        // Behind a `finish` that is still waiting, so it is not answered early
        steps.async {
            call.resolve(["isDone": StorageMove.isDone])
        }
    }

    // Removes what an attempt that failed left behind, so that a budget
    // deleted since does not come back
    @objc func reset(_ call: CAPPluginCall) {
        step(call) {
            let leftover = BackendStorage.documentDir
            if FileManager.default.fileExists(atPath: leftover.path) {
                try FileManager.default.removeItem(at: leftover)
            }
        }
    }

    // Writes one file of what the web view stored, or the next part of it:
    // a budget's, or the global preferences when no budget is named
    @objc func importFile(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), Self.isPlainName(name),
              let text = call.getString("data") else {
            call.reject("\"name\" and \"data\" are required")
            return
        }
        var folder = BackendStorage.dataDir
        if let budgetId = call.getString("budgetId") {
            guard Self.isPlainName(budgetId) else {
                call.reject("\"budgetId\" is not a budget's id")
                return
            }
            // The backend keeps budgets in a folder of its own inside
            // documentDir
            folder = BackendStorage.documentDir
                .appendingPathComponent("Actual")
                .appendingPathComponent(budgetId)
        }
        guard let contents = Data(base64Encoded: text) else {
            call.reject("\"data\" is not base64")
            return
        }
        let isAppended = call.getBool("append", false)
        step(call) {
            let file = folder.appendingPathComponent(name)
            guard isAppended else {
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                try contents.write(to: file, options: .atomic)
                return
            }
            let handle = try FileHandle(forWritingTo: file)
            defer { try? handle.close() }
            try handle.seekToEnd()
            try handle.write(contentsOf: contents)
        }
    }

    @objc func finish(_ call: CAPPluginCall) {
        step(call) {
            StorageMove.isDone = true
        }
    }

    // A single path component: the page names files, and must not be able
    // to name one outside the folder they belong in
    private static func isPlainName(_ name: String) -> Bool {
        return !name.isEmpty && name != "." && name != ".." && !name.contains("/") && !name.contains("\\")
    }

}
