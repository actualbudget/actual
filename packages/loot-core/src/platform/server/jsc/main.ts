// Entry point of the backend bundle the iOS app runs in a JavaScriptCore
// context of its own, outside the web view (built by the mobile web build,
// see vite.jsc.config.mts). The native host evaluates the bundle and calls
// `backend.start()`; from then on it passes the client's messages to
// `__actualReceive` and receives the backend's through `post`.
import './runtime';
import { logger } from '#platform/server/log';
import { initApp } from '#server/main';
import {
  CLIENT_ATTACH,
  decodeBridgeMessage,
  encodeBridgeMessage,
} from '#shared/native-bridge';

import { getNativeHost } from './native';

type Listener = (event: { data: unknown }) => void;

const listeners = new Set<Listener>();

// What the backend's connection module takes for the worker scope
const channel = {
  postMessage(message: unknown) {
    // The host routes replies to its own requests by their id
    const id =
      message !== null && typeof message === 'object' && 'id' in message
        ? message.id
        : null;
    getNativeHost().post(
      encodeBridgeMessage(message),
      typeof id === 'string' ? id : null,
    );
  },
  addEventListener(type: string, listener: Listener) {
    if (type === 'message') {
      listeners.add(listener);
    }
  },
};

// A worker is created along with its page, so the browser backend announces
// itself once and stops. This backend outlives the web view: the page can
// reload, and a background sync can start the backend with no page at all.
// So every client that attaches is told where the backend stands.
let state: 'starting' | 'ready' | 'failed' = 'starting';
let early: unknown[] = [];

function announce() {
  if (state === 'ready') {
    channel.postMessage({ type: 'connect' });
  } else if (state === 'failed') {
    channel.postMessage({ type: 'app-init-failure', BackendInitFailure: true });
  }
}

(globalThis as Record<string, unknown>).__actualReceive = (json: string) => {
  const data = decodeBridgeMessage(json);
  if (
    data !== null &&
    typeof data === 'object' &&
    'type' in data &&
    data.type === CLIENT_ATTACH
  ) {
    announce();
    return;
  }
  if (state === 'starting') {
    // Native code (a background sync) can ask before the backend listens
    early.push(data);
  } else if (state === 'failed') {
    refuse(data);
  } else {
    deliver(data);
  }
};

// Nothing listens when the backend failed to start, and a request left
// unanswered would keep its caller (a background sync) waiting
function refuse(data: unknown) {
  if (data !== null && typeof data === 'object' && 'id' in data) {
    channel.postMessage({
      type: 'error',
      id: data.id,
      error: { type: 'InternalError', message: 'The backend failed to start' },
    });
  }
}

function deliver(data: unknown) {
  for (const listener of listeners) {
    listener({ data });
  }
}

export async function start(): Promise<void> {
  try {
    // The channel stands in for the worker scope the connection expects
    await initApp(false, channel as unknown as Window, {
      // Native sqlite reports as `legacy` (see sqlite/index.jsc.ts), which
      // in a browser means absurd-sql and its need for SharedArrayBuffer.
      // Nothing here uses either.
      isSharedArrayBufferOverrideEnabled: true,
    });
    state = 'ready';
    early.forEach(deliver);
    early = [];
  } catch (error) {
    logger.error('Failed initializing backend:', error);
    state = 'failed';
    early.forEach(refuse);
    early = [];
  }
  announce();
}
