import { v4 as uuidv4 } from 'uuid';

import * as undo from '#platform/client/undo';
import { captureBreadcrumb, captureException } from '#platform/exceptions';
import type { HandlerRequest } from '#platform/server/connection/index-types';

import type * as T from './index-types';

// What the worker posts: the backend's messages, plus its own
type WorkerMessage =
  | T.BackendMessage
  | { type: 'connect' }
  | {
      type: 'capture-exception';
      exc: Error;
      message?: string;
      stack?: string;
      url?: string;
      line?: string;
      column?: string;
    }
  | { type: 'capture-breadcrumb'; data: unknown }
  // Internal messages, ignored here
  | { type: `__${string}` };

const replyHandlers = new Map<string, T.ReplyHandler>();
const listeners = new Map<string, T.PushListener[]>();
// Null once the backend is connected, so later sends post directly
let messageQueue: HandlerRequest[] | null = [];

let globalWorker: Worker | MessagePort | null = null;

class ReconstructedError extends Error {
  url?: string;
  line?: string;
  column?: string;

  constructor(
    message: string | undefined,
    stack: string,
    url?: string,
    line?: string,
    column?: string,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.message = message ?? '';

    Object.defineProperty(this, 'stack', {
      get: function () {
        return 'extended ' + this._stack;
      },
      set: function (value) {
        this._stack = value;
      },
    });

    this.stack = stack;
    this.url = url;
    this.line = line;
    this.column = column;
  }
}

function handleMessage(msg: Exclude<WorkerMessage, { type: 'connect' }>) {
  if (msg.type === 'error') {
    // An error happened while handling a message so cleanup the
    // current reply handler and reject the promise. The error will
    // be propagated to the caller through this promise rejection.
    const { id, error } = msg;
    const handler = replyHandlers.get(id);
    if (handler) {
      replyHandlers.delete(id);
      handler.reject(error);
    }
  } else if (msg.type === 'reply') {
    const { id, result, mutated, undoTag, error } = msg;

    const handler = replyHandlers.get(id);
    if (handler) {
      replyHandlers.delete(id);

      if (!mutated && undoTag !== undefined) {
        undo.gc(undoTag);
      }

      // api/* failures arrive as a reply carrying `error`.
      if (error) {
        handler.reject(error);
      } else {
        handler.resolve(result);
      }
    }
  } else if (msg.type === 'push') {
    const { name, args } = msg;

    const listens = listeners.get(name);
    if (listens) {
      for (let i = 0; i < listens.length; i++) {
        const stop = listens[i](args);
        if (stop === true) {
          break;
        }
      }
    }
  } else {
    // Ignore internal messages that start with __
    if (!msg.type.startsWith('__')) {
      throw new Error('Unknown message type: ' + JSON.stringify(msg));
    }
  }
}

// Note that this does not support retry. If the worker
// dies, it will permanently be disconnected. That should be OK since
// I don't think a worker should ever die due to a system error.
function connectWorker(
  worker: Worker | MessagePort,
  onOpen: (value?: unknown) => void,
  onError: (failure: unknown) => void,
) {
  globalWorker = worker;

  worker.onmessage = (event: MessageEvent) => {
    const msg: WorkerMessage = event.data;

    // The worker implementation implements its own concept of a
    // 'connect' event because the worker is immediately
    // available, but we don't know when the backend is actually
    // ready to handle messages.
    if (msg.type === 'connect') {
      // Null the queue so later sends post directly instead of queueing.
      messageQueue?.forEach(msg => worker.postMessage(msg));
      messageQueue = null;

      // signal to the backend that we're connected to it
      globalWorker?.postMessage({
        name: 'client-connected-to-backend',
      });
      onOpen();
    } else if (msg.type === 'app-init-failure') {
      globalWorker?.postMessage({
        name: '__app-init-failure-acknowledged',
      });
      onError(msg);
    } else if (msg.type === 'capture-exception') {
      captureException(
        msg.stack
          ? new ReconstructedError(
              msg.message,
              msg.stack,
              msg.url,
              msg.line,
              msg.column,
            )
          : msg.exc,
      );

      if (msg.message && msg.message.includes('indexeddb-quota-error')) {
        // Surface this as a typed event so the desktop-client can present a
        // localized message - i18n must not live in loot-core.
        handleMessage({ type: 'push', name: 'indexeddb-quota-error' });
      }
    } else if (msg.type === 'capture-breadcrumb') {
      captureBreadcrumb(msg.data);
    } else {
      handleMessage(msg);
    }
  };

  // In browsers that don't support wasm in workers well (Safari),
  // we run the server on the main process for now. This might not
  // actually be a worker, but instead a message port which we
  // need to start.
  if (worker instanceof MessagePort) {
    worker.start();
  }
}

export const init: T.Init = async function (socket) {
  const worker = socket ?? (await global.Actual.getServerSocket());
  if (!worker) {
    throw new Error('Could not get the backend worker');
  }
  return new Promise((resolve, reject) =>
    connectWorker(worker, resolve, reject),
  );
};

export const send: T.Send = function (
  ...params: Parameters<T.Send>
): ReturnType<T.Send> {
  const [name, args, { catchErrors = false } = {}] = params;
  return new Promise((resolve, reject) => {
    const id = uuidv4();

    replyHandlers.set(id, { resolve, reject });
    const message = {
      id,
      name,
      args,
      undoTag: undo.snapshot(),
      catchErrors,
    };
    if (messageQueue) {
      messageQueue.push(message);
    } else if (globalWorker) {
      globalWorker.postMessage(message);
    } else {
      // The queue is only dropped once a worker has connected
      throw new Error('Not connected to the backend');
    }
  });
};

export const sendCatch: T.SendCatch = function (name, args) {
  return send(name, args, { catchErrors: true });
};

export const listen: T.Listen = function (name, cb) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the event name ties the payload to the callback
  const listener = cb as T.PushListener;
  let listens = listeners.get(name);
  if (!listens) {
    listens = [];
    listeners.set(name, listens);
  }
  listens.push(listener);

  return () => {
    const arr = listeners.get(name);
    if (arr) {
      listeners.set(
        name,
        arr.filter(cb_ => cb_ !== listener),
      );
    }
  };
};

export const unlisten: T.Unlisten = function (name) {
  listeners.set(name, []);
};

export const initServer: T.InitServer = async function () {
  // initServer is used in tests to mock the server
};
export const serverPush: T.ServerPush = async function () {
  // serverPush is used in tests to mock the server
};
export const clearServer: T.ClearServer = async function () {
  // clearServer is used in tests to mock the server
};
export function isOwnRequest(id: string): boolean {
  return replyHandlers.has(id);
}
