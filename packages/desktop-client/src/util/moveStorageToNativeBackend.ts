import { bytesToBase64 } from '@actual-app/core/shared/native-bridge';
import { registerPlugin } from '@capacitor/core';

// Before the iOS and Android apps ran their backend natively, budgets and preferences were
// kept by the web view (in its private file system and IndexedDB), where
// only a backend running in this page can read them. The first launch with
// the native backend therefore starts the previous one once more, asks it
// for every budget's files and writes them where the native one keeps
// budgets. Sign-in, encryption keys and unsynced changes all come along,
// since the files are copied as they are.
//
// The web view's copy is left alone: it is what a failed move is retried
// from, and nothing reads it once the move is recorded as done.
// ponytail: it stays on the device for good.
//
// All of this is temporary. Once nobody is left to move (a few releases
// after the native backend shipped), remove:
//   - this file, and its use in browser-preload.mobile.ts (which then only
//     calls `connectNativeBackend`)
//   - in browser-preload.js: the `export` of `startWorkerBackend`, the
//     `isNativeMobileApp` line of `forceDirectWorker`, and the end of the
//     comment above `const worker`
//   - the `export` of `bytesToBase64` in loot-core's shared/native-bridge.ts
//   - the `storage-export-*` handlers in loot-core (server/storage/app.ts)
//   - in the iOS app: Backend/StorageMove.swift (delete it in Xcode, so its
//     project.pbxproj entries go too), its registration in
//     MainViewController.swift and the `StorageMove.isDone` guard in
//     `BackendStorage.start`
//   - in the Android app: StorageMovePlugin.java, its registration in
//     MainActivity.java and the `StorageMovePlugin.isDone` guard in
//     `BackendPlugin.start`, and the wait for it in BackendHostTest.java
//   - the worker backend's files from the apps' web folder
//     (mobile-client/bin/stage-www.mjs), which only this fallback still uses

// Implemented natively in each app (StorageMove.swift, StorageMovePlugin.java)
const StorageMove = registerPlugin<{
  /** False until everything the web view stored has been moved over. */
  getState(): Promise<{ isDone: boolean }>;
  /** Removes what an earlier attempt that failed wrote. */
  reset(): Promise<void>;
  /** Writes a file of a budget, or the global preferences, into place. */
  importFile(options: {
    budgetId?: string;
    name: string;
    /** The bytes of this part of the file as base64 */
    data: string;
    /** Adds to what earlier parts wrote, instead of starting the file. */
    append: boolean;
  }): Promise<void>;
  /** Records that everything was moved; from here on the backend may run. */
  finish(): Promise<void>;
}>('StorageMove');

// Preferences that only make sense where they were written: a folder of the
// web view's filesystem
const LEFT_BEHIND_PREFS = ['document-dir'];

const BACKEND_START_TIMEOUT_MS = 60_000;
// A backend that stopped answering holds the app on its loading screen for
// this long, on every launch until the move succeeds
const BACKEND_REPLY_TIMEOUT_MS = 30_000;
// Reading a large budget's files out of the web view takes a while
const BUDGET_EXPORT_TIMEOUT_MS = 2 * 60_000;
const IMPORT_PART_BYTES = 3 * 1024 * 1024;

/**
 * Moves what the web view stores to the native backend, if that has not
 * happened yet. Resolves to true once the native backend holds everything
 * (also when there was nothing to move), and to false when the move failed
 * and the app has to keep using the previous backend for now.
 */
export async function moveStorageToNativeBackend(
  startPreviousBackend: () => Worker,
): Promise<boolean> {
  const { isDone } = await StorageMove.getState();
  if (isDone) {
    return true;
  }

  try {
    const prefs = await readStoredPrefs();
    // No database at all: a new install, with nothing to move
    if (prefs !== null) {
      await StorageMove.reset();
      const worker = startPreviousBackend();
      try {
        await moveBudgets(worker);
      } finally {
        worker.terminate();
      }
      for (const key of LEFT_BEHIND_PREFS) {
        delete prefs[key];
      }
      await importFile({
        name: 'global-store.json',
        data: JSON.stringify(prefs),
      });
    }
    await StorageMove.finish();
    return true;
  } catch (error) {
    // Nothing was removed, and the native backend is not started until a
    // move completes, so the next launch simply tries again
    console.error('Moving budgets to the new storage failed', error);
    return false;
  }
}

/**
 * Hands a file to the native side as base64, text as its UTF-8 bytes. It goes
 * over in parts: the bridge holds several copies of each message, and a whole
 * budget at once takes more memory than Android gives an app.
 */
async function importFile({
  data,
  ...file
}: {
  budgetId?: string;
  name: string;
  data: string | Uint8Array;
}) {
  const bytes =
    typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let offset = 0;
  do {
    await StorageMove.importFile({
      ...file,
      data: bytesToBase64(bytes.subarray(offset, offset + IMPORT_PART_BYTES)),
      append: offset > 0,
    });
    offset += IMPORT_PART_BYTES;
  } while (offset < bytes.length);
}

function request<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// The previous backend's global preferences (sign-in, server, encryption
// keys), read straight from its IndexedDB store; null where it never ran
async function readStoredPrefs(): Promise<Record<string, unknown> | null> {
  const databases = await indexedDB.databases();
  if (!databases.some(database => database.name === 'actual')) {
    return null;
  }
  const db = await request(indexedDB.open('actual'));
  try {
    if (!db.objectStoreNames.contains('asyncStorage')) {
      return {};
    }
    const store = db
      .transaction('asyncStorage', 'readonly')
      .objectStore('asyncStorage');
    const [keys, values] = await Promise.all([
      request(store.getAllKeys()),
      request<unknown[]>(store.getAll()),
    ]);
    return Object.fromEntries(
      keys.map((key, index) => [String(key), values[index]]),
    );
  } finally {
    db.close();
  }
}

async function moveBudgets(worker: Worker) {
  const call = await connect(worker);
  // Every budget folder, not the list the app shows, which leaves out a
  // budget whose details could not be read just then
  const ids = await call<string[]>('storage-export-budget-ids');
  for (const id of ids) {
    const files = await call<
      Array<{ name: string; data: string | Uint8Array }>
    >('storage-export-budget', { id }, BUDGET_EXPORT_TIMEOUT_MS);
    for (const { name, data } of files) {
      await importFile({ budgetId: id, name, data });
    }
  }
}

type Call = <T>(name: string, args?: unknown, timeoutMs?: number) => Promise<T>;

// A minimal client for the previous backend. The app's own connection is
// not used: it can only ever be connected to one backend, the one the app
// goes on to run.
function connect(worker: Worker): Promise<Call> {
  return new Promise((resolveConnect, rejectConnect) => {
    const pending = new Map<
      string,
      { resolve: (value: never) => void; reject: (reason: unknown) => void }
    >();
    let nextId = 1;
    const timeout = setTimeout(
      () => rejectConnect(new Error('The previous backend did not start')),
      BACKEND_START_TIMEOUT_MS,
    );

    const call: Call = (name, args, timeoutMs = BACKEND_REPLY_TIMEOUT_MS) =>
      new Promise((resolve, reject) => {
        const id = `move-storage-${nextId++}`;
        const deadline = setTimeout(() => {
          pending.delete(id);
          reject(new Error('The previous backend stopped answering'));
        }, timeoutMs);
        pending.set(id, {
          resolve: value => {
            clearTimeout(deadline);
            resolve(value);
          },
          reject: reason => {
            clearTimeout(deadline);
            reject(reason);
          },
        });
        worker.postMessage({ id, name, args });
      });

    // A backend that died answers nothing, and the app would wait for good
    worker.addEventListener('error', () => {
      const error = new Error('The previous backend stopped');
      clearTimeout(timeout);
      rejectConnect(error);
      pending.forEach(waiting => waiting.reject(error));
      pending.clear();
    });

    worker.addEventListener('message', event => {
      const message = event.data;
      if (message.type === 'connect') {
        clearTimeout(timeout);
        worker.postMessage({ name: 'client-connected-to-backend' });
        resolveConnect(call);
      } else if (message.type === 'app-init-failure') {
        clearTimeout(timeout);
        worker.postMessage({ name: '__app-init-failure-acknowledged' });
        rejectConnect(new Error('The previous backend failed to start'));
      } else if (message.type === 'reply' || message.type === 'error') {
        const waiting = pending.get(message.id);
        pending.delete(message.id);
        if (message.type === 'reply') {
          waiting?.resolve(message.result as never);
        } else {
          waiting?.reject(message.error);
        }
      }
    });
  });
}
