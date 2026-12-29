import {
  CLIENT_ATTACH,
  decodeBridgeMessage,
  encodeBridgeMessage,
} from '@actual-app/core/shared/native-bridge';
import type { ServerSocket } from '@actual-app/core/typings/window';
import { registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

// In the iOS app the backend does not run in a worker of this page: it runs
// natively, outside the web view, on a database file in the app's storage
// (packages/mobile-client/ios/App/App/Backend). This is the page's end of
// the connection. To the rest of the app it looks like the worker it
// replaces: messages are posted to it and arrive through `onmessage`.

type BackendPlugin = {
  /** Starts the backend, unless it already runs. */
  start(): Promise<void>;
  send(options: { message: string }): Promise<void>;
  addListener(
    event: 'message',
    listener: (event: { data: string }) => void,
  ): Promise<PluginListenerHandle>;
};

// Implemented natively in the iOS app. Nothing else registers the plugin.
const NativeBackend = registerPlugin<BackendPlugin>('Backend');

export async function connectNativeBackend(): Promise<ServerSocket> {
  let handler: ServerSocket['onmessage'] = null;
  // The backend can speak before the connection has set `onmessage`
  let early: unknown[] = [];

  const channel: ServerSocket = {
    get onmessage() {
      return handler;
    },
    set onmessage(next) {
      handler = next;
      if (next) {
        const waiting = early;
        early = [];
        waiting.forEach(data => next({ data }));
      }
    },
    postMessage(message) {
      void NativeBackend.send({ message: encodeBridgeMessage(message) });
    },
  };

  function deliver(data: unknown) {
    if (handler) {
      handler({ data });
    } else {
      early.push(data);
    }
  }

  await NativeBackend.addListener('message', event =>
    deliver(decodeBridgeMessage(event.data)),
  );
  try {
    await NativeBackend.start();
    channel.postMessage({ type: CLIENT_ATTACH });
  } catch {
    // Nothing would ever answer, so the app is told what a backend that
    // failed to start tells it
    deliver({ type: 'app-init-failure', BackendInitFailure: true });
  }
  return channel;
}
