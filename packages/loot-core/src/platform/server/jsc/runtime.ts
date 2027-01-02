// The web APIs the backend relies on that a bare JavaScript engine
// (JavaScriptCore, V8) lacks: it has the language (Promise, Intl, typed arrays) but none of what
// a browser or a worker adds on top. Imported first by the entry point, so
// everything is in place before any other module runs.
//
// Each piece is the small part of the API the backend uses, backed by the
// native host where the platform has to do the work.
import 'core-js/stable/url';
import 'core-js/stable/url-search-params';
import { asBytes, isBytes } from '#shared/native-bridge';

import { getNativeHost } from './native';
import type { NativeFetchResponse } from './native';

const native = getNativeHost();
const scope = globalThis as Record<string, unknown>;

// --- globals other code looks up -----------------------------------------

scope.self = globalThis;
scope.navigator = {
  userAgent: 'ActualNativeBackend (iPhone)',
  platform: 'iPhone',
  onLine: true,
};
scope.performance = { now: () => native.now() };
scope.queueMicrotask ??= (callback: () => void) => {
  void Promise.resolve().then(callback);
};
scope.atob = (text: string) => Buffer.from(text, 'base64').toString('latin1');
scope.btoa = (binary: string) =>
  Buffer.from(binary, 'latin1').toString('base64');

// --- console ---------------------------------------------------------------

function describe(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Error) {
    return `${value.name}: ${value.message}\n${value.stack ?? ''}`;
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

function logAs(level: string) {
  return (...args: unknown[]) =>
    native.log(level, args.map(describe).join(' '));
}

scope.console = {
  log: logAs('log'),
  info: logAs('info'),
  debug: logAs('debug'),
  warn: logAs('warn'),
  error: logAs('error'),
  trace: logAs('debug'),
  group: logAs('log'),
  groupCollapsed: logAs('log'),
  groupEnd: () => undefined,
  table: logAs('log'),
  time: () => undefined,
  timeEnd: () => undefined,
};

// --- timers ------------------------------------------------------------------

type Timer = {
  callback: (...args: unknown[]) => void;
  args: unknown[];
  repeats: boolean;
};

const timers = new Map<number, Timer>();
let nextTimerId = 1;

function startTimer(
  repeats: boolean,
  callback: Timer['callback'],
  delay = 0,
  args: unknown[],
): number {
  const id = nextTimerId++;
  timers.set(id, { callback, args, repeats });
  native.setTimer(id, Math.max(0, Number(delay) || 0), repeats);
  return id;
}

function stopTimer(id: number | undefined) {
  if (id != null && timers.delete(id)) {
    native.clearTimer(id);
  }
}

scope.setTimeout = (
  cb: Timer['callback'],
  delay?: number,
  ...args: unknown[]
) => startTimer(false, cb, delay, args);
scope.setInterval = (
  cb: Timer['callback'],
  delay?: number,
  ...args: unknown[]
) => startTimer(true, cb, delay, args);
scope.setImmediate = (cb: Timer['callback'], ...args: unknown[]) =>
  startTimer(false, cb, 0, args);
scope.clearTimeout = stopTimer;
scope.clearInterval = stopTimer;
scope.clearImmediate = stopTimer;

// Called by the host when a timer is due
scope.__actualFireTimer = (id: number) => {
  const timer = timers.get(id);
  if (!timer) {
    return;
  }
  if (!timer.repeats) {
    timers.delete(id);
  }
  timer.callback(...timer.args);
};

// --- random numbers ----------------------------------------------------------

scope.crypto = {
  getRandomValues<T extends ArrayBufferView>(array: T): T {
    asBytes(array).set(new Uint8Array(native.randomBytes(array.byteLength)));
    return array;
  },
  randomUUID(): string {
    const bytes = new Uint8Array(native.randomBytes(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0'));
    return [
      hex.slice(0, 4).join(''),
      hex.slice(4, 6).join(''),
      hex.slice(6, 8).join(''),
      hex.slice(8, 10).join(''),
      hex.slice(10).join(''),
    ].join('-');
  },
};

// --- text encoding -----------------------------------------------------------

scope.TextEncoder = class TextEncoder {
  readonly encoding = 'utf-8';
  encode(text = ''): Uint8Array {
    return new Uint8Array(native.encodeText(String(text)));
  }
};

scope.TextDecoder = class TextDecoder {
  readonly encoding: string;
  readonly fatal: boolean;

  constructor(label = 'utf-8', { fatal = false }: { fatal?: boolean } = {}) {
    this.encoding = String(label).toLowerCase();
    this.fatal = fatal;
    try {
      native.decodeText(new Uint8Array(0), this.encoding, false);
    } catch {
      throw new RangeError(
        `The encoding label provided ('${label}') is invalid.`,
      );
    }
  }

  decode(input?: ArrayBuffer | ArrayBufferView): string {
    if (input == null) {
      return '';
    }
    try {
      return native.decodeText(asBytes(input), this.encoding, this.fatal);
    } catch {
      throw new TypeError('The encoded data was not valid.');
    }
  }
};

// --- abort signals -----------------------------------------------------------

function abortError(): Error {
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

class AbortSignalPolyfill {
  aborted = false;
  reason: unknown = undefined;
  onabort: (() => void) | null = null;
  private listeners = new Set<() => void>();

  static timeout(delay: number): AbortSignalPolyfill {
    const controller = new AbortControllerPolyfill();
    startTimer(false, () => controller.abort(), delay, []);
    return controller.signal;
  }

  addEventListener(type: string, listener: () => void) {
    if (type === 'abort') {
      this.listeners.add(listener);
    }
  }

  removeEventListener(type: string, listener: () => void) {
    if (type === 'abort') {
      this.listeners.delete(listener);
    }
  }

  throwIfAborted() {
    if (this.aborted) {
      throw this.reason;
    }
  }

  // Not part of the web API: used by the controller below
  fire(reason: unknown) {
    if (this.aborted) {
      return;
    }
    this.aborted = true;
    this.reason = reason ?? abortError();
    this.onabort?.();
    this.listeners.forEach(listener => listener());
  }
}

class AbortControllerPolyfill {
  readonly signal = new AbortSignalPolyfill();
  abort(reason?: unknown) {
    this.signal.fire(reason);
  }
}

scope.AbortSignal = AbortSignalPolyfill;
scope.AbortController = AbortControllerPolyfill;

// --- fetch -------------------------------------------------------------------

type HeadersInput =
  | HeadersPolyfill
  | Record<string, string>
  | Array<[string, string]>
  | undefined
  | null;

class HeadersPolyfill {
  private values = new Map<string, string>();

  constructor(init?: HeadersInput) {
    if (init instanceof HeadersPolyfill) {
      init.forEach((value, name) => this.set(name, value));
    } else if (Array.isArray(init)) {
      for (const [name, value] of init) {
        this.append(name, value);
      }
    } else if (init) {
      for (const name of Object.keys(init)) {
        this.set(name, init[name]);
      }
    }
  }

  get(name: string): string | null {
    return this.values.get(name.toLowerCase()) ?? null;
  }
  has(name: string): boolean {
    return this.values.has(name.toLowerCase());
  }
  set(name: string, value: string) {
    this.values.set(name.toLowerCase(), String(value));
  }
  append(name: string, value: string) {
    const existing = this.get(name);
    this.set(name, existing === null ? value : `${existing}, ${value}`);
  }
  delete(name: string) {
    this.values.delete(name.toLowerCase());
  }
  forEach(callback: (value: string, name: string) => void) {
    this.values.forEach((value, name) => callback(value, name));
  }
  entries() {
    return this.values.entries();
  }
  keys() {
    return this.values.keys();
  }
  [Symbol.iterator]() {
    return this.values.entries();
  }
  toRecord(): Record<string, string> {
    return Object.fromEntries(this.values);
  }
}

class ResponsePolyfill {
  readonly status: number;
  readonly statusText: string;
  readonly ok: boolean;
  readonly url: string;
  readonly headers: HeadersPolyfill;
  readonly type: 'basic' | 'opaqueredirect';
  readonly redirected = false;
  private body: ArrayBuffer;

  constructor(response: NativeFetchResponse, isRedirect = false) {
    this.type = isRedirect ? 'opaqueredirect' : 'basic';
    this.status = response.status;
    this.statusText = response.statusText;
    this.ok = response.status >= 200 && response.status < 300;
    this.url = response.url;
    this.headers = new HeadersPolyfill(response.headers);
    this.body = response.body;
  }

  async arrayBuffer(): Promise<ArrayBuffer> {
    return this.body;
  }
  async text(): Promise<string> {
    return native.decodeText(new Uint8Array(this.body), 'utf-8', false);
  }
  async json(): Promise<unknown> {
    return JSON.parse(await this.text());
  }
}

const REDIRECT_STATUSES = [301, 302, 303, 307, 308];

type FetchInit = {
  method?: string;
  headers?: HeadersInput;
  body?: unknown;
  redirect?: string;
  signal?: AbortSignalPolyfill | null;
};

function fetchBody(
  body: unknown,
  headers: HeadersPolyfill,
): string | Uint8Array | null {
  if (body == null) {
    return null;
  }
  if (typeof body === 'string') {
    return body;
  }
  if (isBytes(body)) {
    return asBytes(body);
  }
  if (body instanceof URLSearchParams) {
    if (!headers.has('content-type')) {
      headers.set('content-type', 'application/x-www-form-urlencoded');
    }
    return body.toString();
  }
  throw new TypeError('fetch: this kind of request body is not supported');
}

scope.Headers = HeadersPolyfill;
scope.Response = ResponsePolyfill;
scope.fetch = (
  input: string | URL | { url: string },
  init: FetchInit = {},
): Promise<ResponsePolyfill> =>
  new Promise((resolve, reject) => {
    const signal = init.signal;
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const headers = new HeadersPolyfill(init.headers);
    const redirect = init.redirect === 'manual' ? 'manual' : 'follow';
    const cancel = native.fetch(
      {
        url:
          typeof input === 'string'
            ? input
            : 'href' in input
              ? input.href
              : input.url,
        method: (init.method ?? 'GET').toUpperCase(),
        body: fetchBody(init.body, headers),
        headers: headers.toRecord(),
        redirect,
      },
      (error, response) => {
        signal?.removeEventListener('abort', onAbort);
        if (error != null || !response) {
          // What a browser's fetch rejects with when the network fails
          reject(new TypeError(error ?? 'Network request failed'));
        } else {
          resolve(
            new ResponsePolyfill(
              response,
              redirect === 'manual' &&
                REDIRECT_STATUSES.includes(response.status),
            ),
          );
        }
      },
    );
    function onAbort() {
      cancel();
      reject(signal?.reason);
    }
    signal?.addEventListener('abort', onAbort);
  });
