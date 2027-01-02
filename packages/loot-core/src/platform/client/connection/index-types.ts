import type { Handlers } from '#types/handlers';
import type { ServerEvents } from '#types/server-events';
// The part of a Worker the connection uses. The mobile apps hand over one
// of these: their backend runs natively, not in a worker.
export type ServerSocket = {
  onmessage: ((event: Pick<MessageEvent, 'data'>) => void) | null;
  postMessage(message: unknown): void;
};

/** A backend to connect to: a worker, a port to one, or a native backend. */
export type Socket = Worker | MessagePort | ServerSocket;

/**
 * Connect to the backend. Reads the socket from
 * `global.Actual.getServerSocket()` unless one is passed directly.
 */
export declare function init(socket?: Socket): Promise<unknown>;
export type Init = typeof init;

/** Error shape posted by the backend when a handler rejects. */
export type ConnectionError = {
  /** Stable, machine-readable failure code (e.g. 'network-failure') */
  code?: string;
  name?: string;
  cause?: unknown;
} & (
  | { type: 'APIError'; message: string }
  // A ServerError can be built from a rejection without a message
  | { type: 'ServerError'; message?: string }
);

/**
 * A message from the backend: the reply to a `send`, or an event it pushes.
 * Messages cross a worker or IPC boundary, so they are not checked at runtime.
 */
export type BackendMessage =
  | {
      type: 'reply';
      id: string;
      result?: unknown;
      mutated?: boolean;
      undoTag?: string;
      // api/* failures arrive as a reply carrying `error`
      error?: unknown;
    }
  | { type: 'error'; id: string; error: unknown }
  | { type: 'push'; name: string; args?: unknown }
  // Sent when the backend could not start; the whole message is passed on as
  // the rejection reason
  | { type: 'app-init-failure' };

/**
 * Settles the promise of a pending `send`. Method syntax, so the typed
 * `resolve` of each `send` promise can be stored.
 */
export type ReplyHandler = {
  resolve(result: unknown): void;
  reject(error: unknown): void;
};

/** A `listen` callback, stored for any event with its payload unchecked. */
export type PushListener = (args: unknown) => unknown;

/**
 * Send a command to the browser server.
 *
 * @param name The name of the command to be executed by the browser server.
 * @param args The command arguments.
 * @param options The options for the command. If `catchErrors` is true,
 * and an error occurs, the promise will be resolved with an object that
 * has an `error` property. Otherwise, the promise will be rejected with the error.
 * @returns A promise that resolves with the command result, or rejects with an error if one occurs.
 * If you want to catch errors as part of the resolved value instead of rejecting, use `sendCatch` instead.
 */
export declare function send<K extends keyof Handlers>(
  name: K,
  args: Parameters<Handlers[K]>[0],
  options: { catchErrors: true },
): Promise<
  | { data: Awaited<ReturnType<Handlers[K]>>; error: undefined }
  | { data: undefined; error: ConnectionError }
>;
export declare function send<K extends keyof Handlers>(
  name: K,
  args?: Parameters<Handlers[K]>[0],
  options?: { catchErrors?: boolean },
): Promise<Awaited<ReturnType<Handlers[K]>>>;
export type Send = typeof send;

/**
 * Send a command to the browser server.
 *
 * @param name The name of the command to be executed by the browser server.
 * @param args The command arguments.
 * @returns A promise that resolves with an object containing either the command result or an error if one occurs.
 * The promise will never reject, as errors are caught and returned as part of the resolved value.
 */
export declare function sendCatch<K extends keyof Handlers>(
  name: K,
  args?: Parameters<Handlers[K]>[0],
): Promise<
  | { data: Awaited<ReturnType<Handlers[K]>>; error: undefined }
  | { data: undefined; error: ConnectionError }
>;
export type SendCatch = typeof sendCatch;

/** Server push listeners */

/**
 * Listen to events pushed to the client from the browser server.
 *
 * @param name The name of the event to listen to.
 * @param cb The callback to be called when the event is received.
 * @returns A function that can be called to unregister the listener.
 */
export declare function listen<K extends keyof ServerEvents>(
  name: K,
  cb: (arg: ServerEvents[K]) => void,
): () => void;
export type Listen = typeof listen;

/**
 * Stop listening to events pushed to the client from the browser server.
 *
 * @param name The name of the event to stop listening to.
 */
export declare function unlisten(name: string): void;
export type Unlisten = typeof unlisten;

/** Mock functions */
export declare function initServer(handlers: Partial<Handlers>): void;
export type InitServer = typeof initServer;

export declare function serverPush(name: string, args: unknown): void;
export type ServerPush = typeof serverPush;

export declare function clearServer(): Promise<void>;
export type ClearServer = typeof clearServer;
