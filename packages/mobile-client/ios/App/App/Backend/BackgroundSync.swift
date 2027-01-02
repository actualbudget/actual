import BackgroundTasks
import UIKit

// Syncs the budget that was open last while the app is in the background,
// so it is up to date when opened. The backend runs outside the web view
// (see BackendRuntime), which is what makes this possible: iOS suspends the
// web view, but lets a background task run the backend on its own.
//
// iOS decides when, and whether, the task runs: typically a few times a day
// for an app that is used regularly, and never for one the user has swiped
// away in the app switcher.
enum BackgroundSync {

    // Also listed under BGTaskSchedulerPermittedIdentifiers in Info.plist
    private static let taskIdentifier = "com.actualbudget.actual.sync"
    private static let minimumInterval: TimeInterval = 60 * 60

    // Has to run before the app finishes launching
    static func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: taskIdentifier, using: nil) { task in
            run(task)
        }
        NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
        ) { _ in
            schedule()
        }
    }

    private static func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: taskIdentifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: minimumInterval)
        do {
            try BGTaskScheduler.shared.submit(request)
        } catch {
            // Background refresh is switched off, or this is a simulator
            NSLog("[backend] background sync was not scheduled: %@", String(describing: error))
        }
    }

    private static func run(_ task: BGTask) {
        // A task has to be asked for again each time it has run
        schedule()

        // Completing a task twice is an error, and both the sync and the
        // deadline can get there
        let lock = NSLock()
        var isCompleted = false
        func complete(_ success: Bool) {
            lock.lock()
            let wasCompleted = isCompleted
            isCompleted = true
            lock.unlock()
            if !wasCompleted {
                task.setTaskCompleted(success: success)
            }
        }

        // Out of time. A sync cut short is picked up by the next one.
        task.expirationHandler = {
            complete(false)
        }
        guard BackendStorage.start() else {
            complete(true)
            return
        }
        BackendRuntime.shared.request("sync-last-budget") { result in
            switch result {
            case .success(let value):
                let status = (value as? [String: Any])?["status"] as? String
                complete(status != "failed")
            case .failure:
                complete(false)
            }
        }
    }
}
