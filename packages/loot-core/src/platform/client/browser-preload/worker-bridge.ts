import { initBackend as initSQLBackend } from 'absurd-sql/dist/indexeddb-main-thread';

import { logger } from '#platform/server/log';

/** The fields the bridge reads; everything else is passed along as is. */
type BridgeMessage = {
  type?: string;
  name?: string;
  msg?: BridgeMessage;
  pendingMsg?: Record<string, unknown> | null;
  budgetToRestore?: string | null;
  budgetId?: string | null;
  role?: string;
  level?: string;
  args?: unknown;
  [key: string]: unknown;
};

// How long a leaving leader waits for the backend to let go of its storage
// before the worker is terminated regardless. The IndexedDB fallback writes
// a large budget whole here, which can take a good part of a second.
const STORAGE_RELEASE_TIMEOUT_MS = 3000;
const STORAGE_RELEASE_REQUEST_ID = '__storage-release';
const RESTORE_REQUEST_ID = '__restore-budget';
// The one request a backend that failed to start still has to hear
const INIT_FAILURE_ACKNOWLEDGED = '__app-init-failure-acknowledged';

/** The part of a Worker the release step needs; fakes stand in for tests. */
export type TerminatableWorker = {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: unknown) => void;
  addEventListener: (
    type: 'message',
    handler: (event: MessageEvent) => void,
  ) => void;
  terminate: () => void;
};

/** The part of a SharedWorker port the bridge needs; fakes stand in for tests. */
export type SharedPort = {
  postMessage: (message: unknown) => void;
  start: () => void;
  addEventListener: (
    type: 'message',
    handler: (event: MessageEvent) => void,
  ) => void;
};

/**
 * Asks the backend to let go of its storage before the worker is
 * terminated: the IndexedDB fallback persists its pending write, the OPFS
 * store closes its access handles and releases the budget lock. A worker
 * terminated outright releases access handles asynchronously, which makes
 * the next leader's pool install retry. Terminates after a short timeout
 * either way, so a hung backend cannot block the handover.
 */
export function releaseStorageThenTerminate(
  worker: TerminatableWorker,
  timeoutMs = STORAGE_RELEASE_TIMEOUT_MS,
) {
  // Nothing else may hear from this worker now: its messages would reach a
  // coordinator that no longer routes for it
  worker.onmessage = null;
  let isTerminated = false;
  const terminate = () => {
    if (!isTerminated) {
      isTerminated = true;
      clearTimeout(timer);
      worker.terminate();
    }
  };
  const timer = setTimeout(terminate, timeoutMs);
  worker.addEventListener('message', event => {
    const message: BridgeMessage | null = event.data;
    if (message?.id === STORAGE_RELEASE_REQUEST_ID) {
      terminate();
    }
  });
  requestStorageRelease(worker);
}

/** Asks the backend to persist and let go of its storage; `id` names the reply. */
export function requestStorageRelease(
  worker: Pick<TerminatableWorker, 'postMessage'>,
  id = STORAGE_RELEASE_REQUEST_ID,
) {
  worker.postMessage({
    id,
    name: 'storage-release',
    args: undefined,
    catchErrors: true,
  });
}

function isRestoreSuccess(reply: BridgeMessage) {
  const result = reply.result as
    | { error?: unknown; data?: { error?: unknown } | null }
    | undefined;
  return !result?.error && !result?.data?.error;
}

/** The Worker-like surface the connection layer interacts with. */
export type WorkerLike = {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage: (msg: unknown) => void;
  addEventListener: (type: string, handler: (e: MessageEvent) => void) => void;
  start?: () => void;
  terminate?: () => void;
};

/**
 * WorkerBridge wraps a SharedWorker port and presents a Worker-like interface
 * (onmessage, postMessage, addEventListener, start) to the connection layer.
 *
 * The SharedWorker coordinator assigns each tab a role per budget:
 *   - LEADER: this tab runs the backend in a dedicated Worker
 *   - FOLLOWER: this tab routes messages through the SharedWorker to the leader
 *
 * Multiple budgets can be open simultaneously — each has its own leader.
 */
export class WorkerBridge {
  _sharedPort: SharedPort;
  _onmessage: ((e: MessageEvent) => void) | null;
  _listeners: { type: string; handler: (e: MessageEvent) => void }[];
  _started: boolean;
  _isInitialized: boolean;
  _currentBudgetId: string | null;
  _wasHidden: boolean;
  _onVisibilityChange: () => void;
  // Requests forwarded while a new leader's backend is still starting, or
  // still restoring its budget. A backend only listens once it has started,
  // so a request sent sooner is lost and the tab that made it waits forever;
  // one sent before the restore runs against a backend with no database open
  _heldRequests: unknown[] | null;
  localBackendWorker: Worker | null;
  backendWorkerUrl: URL;

  constructor(sharedPort: SharedPort, backendWorkerUrl: URL) {
    this._sharedPort = sharedPort;
    this._onmessage = null;
    this._listeners = [];
    this._started = false;
    this._isInitialized = false;
    this._currentBudgetId = null;
    this._wasHidden = document.visibilityState === 'hidden';
    this._heldRequests = null;
    this.localBackendWorker = null;
    this.backendWorkerUrl = backendWorkerUrl;

    this._onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        this._wasHidden = true;
      } else if (this._wasHidden) {
        this._wasHidden = false;
        this._resumeAssociation();
      }
    };

    // Listen for all messages from the SharedWorker port
    sharedPort.addEventListener('message', e => this._onSharedMessage(e));
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  set onmessage(handler: ((e: MessageEvent) => void) | null) {
    this._onmessage = handler;
    // Setting onmessage on a real MessagePort implicitly starts it.
    // We need to do this explicitly on the underlying port.
    if (!this._started) {
      this._started = true;
      this._sharedPort.start();
    }
  }

  get onmessage() {
    return this._onmessage;
  }

  postMessage(msg: unknown) {
    // All messages go through the SharedWorker for coordination.
    // The SharedWorker forwards to the leader's Worker via __to-worker.
    this._sharedPort.postMessage(msg);
  }

  addEventListener(type: string, handler: (e: MessageEvent) => void) {
    this._listeners.push({ type, handler });
  }

  start() {
    if (!this._started) {
      this._started = true;
      this._sharedPort.start();
    }
  }

  _terminateLocalBackendWorker() {
    const worker = this.localBackendWorker;
    this._heldRequests = null;
    if (worker) {
      this.localBackendWorker = null;
      releaseStorageThenTerminate(worker);
    }
  }

  _dispatch(event: MessageEvent) {
    if (this._onmessage) this._onmessage(event);
    for (const { type, handler } of this._listeners) {
      if (type === 'message') handler(event);
    }
  }

  _onSharedMessage(event: MessageEvent) {
    const msg: BridgeMessage = event.data;

    // Elected as leader: create the real backend Worker on this tab
    if (msg && msg.type === '__become-leader') {
      this._createLocalWorker(
        msg.initMsg,
        msg.budgetToRestore ?? null,
        msg.pendingMsg ?? null,
      );
      return;
    }

    // Forward requests from SharedWorker to our local Worker
    if (msg && msg.type === '__to-worker') {
      const request = msg.msg;
      if (this._heldRequests && request?.name !== INIT_FAILURE_ACKNOWLEDGED) {
        this._heldRequests.push(msg.msg);
      } else if (this.localBackendWorker) {
        this.localBackendWorker.postMessage(msg.msg);
      }
      return;
    }

    // Leadership transfer: this tab is closing the budget but other tabs
    // still need it. Terminate our Worker (don't actually close-budget on
    // the backend) and dispatch a synthetic reply so the UI navigates to
    // show-budgets normally.
    if (msg && msg.type === '__close-and-transfer') {
      logger.log('[WorkerBridge] Leadership transferred — terminating Worker');
      this._applyRole('UNASSIGNED', null);
      // Only dispatch a synthetic reply if there's an actual close-budget
      // request to complete. When requestId is null the eviction was
      // triggered externally (e.g. another tab deleted this budget).
      if (msg.requestId) {
        this._dispatch(
          new MessageEvent('message', {
            data: { type: 'reply', id: msg.requestId, data: {} },
          }),
        );
      }
      return;
    }

    // Role change notification
    if (msg && msg.type === '__role-change') {
      const role = msg.role ?? 'UNASSIGNED';
      const budgetId = msg.budgetId ?? null;
      this._applyRole(role, budgetId);
      logger.log(
        `[WorkerBridge] Role: ${role}${budgetId ? ` (budget: ${budgetId})` : ''}`,
      );
      return;
    }

    // Surface SharedWorker console output in this tab's DevTools. This is the
    // replay side of the coordinator's console forwarding, so it must use the
    // real console (not logger).
    if (msg && msg.type === '__shared-worker-console') {
      const args = Array.isArray(msg.args) ? msg.args : [];
      switch (msg.level) {
        case 'warn':
          // oxlint-disable-next-line actual/prefer-logger-over-console
          console.warn(...args);
          break;
        case 'error':
          // oxlint-disable-next-line actual/prefer-logger-over-console
          console.error(...args);
          break;
        case 'info':
          // oxlint-disable-next-line actual/prefer-logger-over-console
          console.info(...args);
          break;
        default:
          // oxlint-disable-next-line actual/prefer-logger-over-console
          console.log(...args);
      }
      return;
    }

    // Respond to heartbeat pings
    if (msg && msg.type === '__heartbeat-ping') {
      this._sharedPort.postMessage({ type: '__heartbeat-pong' });
      return;
    }

    // Everything else goes to the connection layer
    if (msg && msg.type === 'push' && msg.name === 'show-budgets') {
      this._applyRole('UNASSIGNED', null);
    }
    this._dispatch(event);
  }

  markInitialized() {
    this._isInitialized = true;
  }

  _normalizeBudgetId(budgetId: string | null): string | null {
    if (
      typeof budgetId === 'string' &&
      budgetId.length > 0 &&
      !budgetId.startsWith('__')
    ) {
      return budgetId;
    }
    return null;
  }

  _applyRole(role: string, budgetId: string | null) {
    this._currentBudgetId = this._normalizeBudgetId(budgetId);

    if (role !== 'LEADER') {
      this._terminateLocalBackendWorker();
    }
  }

  _resumeAssociation() {
    if (!this._isInitialized) {
      return;
    }
    this._sharedPort.postMessage({
      type: '__resume-tab',
      budgetId: this._currentBudgetId,
    });
  }

  _createLocalWorker(
    initMsg: unknown,
    budgetToRestore: string | null,
    pendingMsg: Record<string, unknown> | null,
  ) {
    this._terminateLocalBackendWorker();
    const localWorker = new Worker(this.backendWorkerUrl);
    this.localBackendWorker = localWorker;
    initSQLBackend(localWorker);
    // Other tabs send requests while this backend starts; hold them until
    // it has connected, or, during a takeover, until the restored budget is
    // open (the restore reply releases them)
    this._heldRequests = [];
    const restoredBudgetId = budgetToRestore;
    const restoresBudget = restoredBudgetId !== null;
    const releaseHeldRequests = () => {
      if (this.localBackendWorker !== localWorker || !this._heldRequests) {
        return;
      }
      const held = this._heldRequests;
      this._heldRequests = null;
      if (held.length > 0) {
        logger.log(
          `[WorkerBridge] Backend ready, sending ${held.length} held request(s)`,
        );
      }
      for (const request of held) {
        localWorker.postMessage(request);
      }
    };

    const sharedPort = this._sharedPort;
    localWorker.onmessage = workerEvent => {
      const workerMsg: BridgeMessage = workerEvent.data;
      // absurd-sql internal messages are handled by initSQLBackend
      if (
        workerMsg &&
        typeof workerMsg.type === 'string' &&
        workerMsg.type.startsWith('__absurd:')
      ) {
        return;
      }
      // After the backend connects, automatically reload the budget that was
      // open before the leader left (e.g. page refresh). This lets other tabs
      // continue working without being sent to the budget list.
      if (workerMsg.type === 'connect') {
        if (budgetToRestore) {
          logger.log(
            `[WorkerBridge] Backend connected, restoring budget "${budgetToRestore}"`,
          );
          const id = budgetToRestore;
          budgetToRestore = null;
          localWorker.postMessage({
            id: RESTORE_REQUEST_ID,
            name: 'load-budget',
            args: { id },
            catchErrors: true,
          });
          // Tell SharedWorker to track the restore request so
          // currentBudgetId gets updated when the reply arrives.
          sharedPort.postMessage({
            type: '__track-restore',
            requestId: RESTORE_REQUEST_ID,
            budgetId: id,
          });
        } else {
          if (pendingMsg) {
            const toSend = pendingMsg;
            pendingMsg = null;
            localWorker.postMessage(toSend);
          }
          // The backend repeats its connect message while a restore runs,
          // which must not let requests in ahead of the restored budget
          if (!restoresBudget) {
            releaseHeldRequests();
          }
        }
      }
      sharedPort.postMessage({ type: '__from-worker', msg: workerMsg });
      if (workerMsg.id === RESTORE_REQUEST_ID) {
        releaseHeldRequests();
        if (isRestoreSuccess(workerMsg)) {
          sharedPort.postMessage({
            type: '__from-worker',
            msg: {
              type: 'push',
              name: 'backend-reconnected',
              args: { budgetId: restoredBudgetId },
            },
          });
        }
      }
    };

    localWorker.postMessage(initMsg);
  }
}
