import { v4 as uuidv4 } from 'uuid';

import * as undo from '#platform/client/undo';
import type { HandlerRequest } from '#platform/server/connection/index-types';

import type * as T from './index-types';

// The client the preload script passes to `ipcConnect`
type IpcClient = Parameters<Parameters<typeof global.Actual.ipcConnect>[0]>[0];

const replyHandlers = new Map<string, T.ReplyHandler>();
const listeners = new Map<string, T.PushListener[]>();
let messageQueue: HandlerRequest[] = [];
let socketClient: IpcClient | null = null;

// Set once the backend process reports it could not start. From then on every
// pending and future request is rejected with the failure payload so the app
// surfaces it (via the FatalError modal) instead of waiting forever.
let appInitFailure: T.BackendMessage | null = null;

function rejectAllPendingRequests(failure: T.BackendMessage) {
  for (const handler of replyHandlers.values()) {
    handler.reject(failure);
  }
  replyHandlers.clear();
}

// A Node Buffer that went through IPC arrives as `{ type: 'Buffer', data }`
function isSerializedBuffer(
  value: unknown,
): value is { type: 'Buffer'; data: number[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'Buffer' &&
    'data' in value &&
    Array.isArray(value.data)
  );
}

function connectSocket(onOpen: (value?: unknown) => void) {
  global.Actual.ipcConnect(function (client) {
    client.on('message', data => {
      const msg: T.BackendMessage = data;

      if (msg.type === 'app-init-failure') {
        appInitFailure = msg;
        rejectAllPendingRequests(msg);
      } else if (msg.type === 'error') {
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
        let { result } = msg;
        const { id, mutated, undoTag, error } = msg;

        // Check if the result is a serialized buffer, and if so
        // convert it to a Uint8Array. This is only needed when working
        // with node; the web version connection layer automatically
        // supports buffers
        if (isSerializedBuffer(result)) {
          result = new Uint8Array(result.data);
        }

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
        throw new Error('Unknown message type: ' + JSON.stringify(msg));
      }
    });

    socketClient = client;

    // Send any messages that were queued while closed
    if (messageQueue.length > 0) {
      messageQueue.forEach(msg => client.emit('message', msg));
      messageQueue = [];
    }

    onOpen();
  });
}

export const init: T.Init = async function () {
  return new Promise(connectSocket);
};

export const send: T.Send = function (
  ...params: Parameters<T.Send>
): ReturnType<T.Send> {
  const [name, args, { catchErrors = false } = {}] = params;
  return new Promise((resolve, reject) => {
    if (appInitFailure) {
      reject(appInitFailure);
      return;
    }

    const id = uuidv4();
    replyHandlers.set(id, { resolve, reject });

    if (socketClient) {
      socketClient.emit('message', {
        id,
        name,
        args,
        undoTag: undo.snapshot(),
        catchErrors: !!catchErrors,
      });
    } else {
      messageQueue.push({
        id,
        name,
        args,
        undoTag: undo.snapshot(),
        catchErrors,
      });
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

export const clearServer: T.ClearServer = async function () {
  // clearServer is used in tests to mock the server. The IPC client from the
  // preload script cannot be closed.
};
export const initServer: T.InitServer = async function () {
  // initServer is used in tests to mock the server
};
export const serverPush: T.ServerPush = async function () {
  // serverPush is used in tests to mock the server
};
export function isOwnRequest(id: string): boolean {
  return replyHandlers.has(id);
}
