// What the native host (the iOS or Android app) hands to the backend when it
// runs in a bare JavaScript engine (JavaScriptCore on iOS, V8 on Android)
// instead of a web view worker. Everything here is synchronous unless it
// takes a callback: the host runs the backend on a thread of its own, so
// blocking calls block nothing else.
//
// The hosts live in packages/mobile-client: ios/App/App/Backend (Swift) and
// android/app/src/main/java/org/actualbudget/Backend*.java.

type NativeDatabase = number;
type NativeStatement = number;
type NativeSqlValue = string | number | null;

export type NativeFetchResponse = {
  status: number;
  statusText: string;
  url: string;
  headers: Record<string, string>;
  body: ArrayBuffer;
};

export type NativeHost = {
  // Where global preferences and budgets live, and the read-only folder
  // holding the bundled default database and migrations
  readonly dataDir: string;
  readonly documentDir: string;
  readonly resourceDir: string;

  log(level: string, message: string): void;
  // Milliseconds from a monotonic clock
  now(): number;
  // The host calls `__actualFireTimer(id)` when a timer is due
  setTimer(id: number, delayMs: number, repeats: boolean): void;
  clearTimer(id: number): void;
  // A message for the client; the host calls `__actualReceive(json)` with
  // the client's messages
  // `id` is the id of the request the message answers, when it is a reply
  post(json: string, id: string | null): void;

  randomBytes(count: number): ArrayBuffer;
  encodeText(text: string): ArrayBuffer;
  // Throws for an unknown encoding label, and for malformed input when
  // `fatal` is set
  decodeText(bytes: Uint8Array, label: string, fatal: boolean): string;

  sqlite: {
    open(path: string): NativeDatabase;
    // An in-memory database loaded from the bytes of a database file
    openBytes(bytes: Uint8Array): NativeDatabase;
    close(db: NativeDatabase): void;
    exec(db: NativeDatabase, sql: string): void;
    prepare(db: NativeDatabase, sql: string): NativeStatement;
    finalize(statement: NativeStatement): void;
    all(statement: NativeStatement, params: NativeSqlValue[]): unknown[];
    // Resolves to the number of rows changed
    run(statement: NativeStatement, params: NativeSqlValue[]): number;
    serialize(db: NativeDatabase): ArrayBuffer;
    defineFunction(
      db: NativeDatabase,
      name: string,
      arity: number,
      fn: (...args: NativeSqlValue[]) => unknown,
    ): void;
  };

  fs: {
    exists(path: string): boolean;
    isDirectory(path: string): boolean;
    mkdir(path: string): void;
    listDir(path: string): string[];
    readText(path: string): string;
    readBytes(path: string): ArrayBuffer;
    // Replaces the file in one step, so a failed write leaves the old one
    write(path: string, contents: string | Uint8Array): void;
    copy(from: string, to: string): void;
    // A file, or an empty folder
    remove(path: string): void;
    // Milliseconds since the epoch
    modifiedTime(path: string): number;
  };

  fetch(
    request: {
      url: string;
      method: string;
      headers: Record<string, string>;
      body: string | Uint8Array | null;
      /** `manual` hands a redirect back as the response it is. */
      redirect: 'follow' | 'manual';
    },
    callback: (error: string | null, response?: NativeFetchResponse) => void,
  ): // Cancels the request; the callback is then never called
  () => void;

  crypto: {
    pbkdf2Sha512(
      secret: Uint8Array,
      salt: Uint8Array,
      iterations: number,
      keyLength: number,
    ): ArrayBuffer;
    // The 16 byte tag follows the ciphertext
    aesGcmEncrypt(
      key: Uint8Array,
      iv: Uint8Array,
      data: Uint8Array,
    ): ArrayBuffer;
    aesGcmDecrypt(
      key: Uint8Array,
      iv: Uint8Array,
      data: Uint8Array,
    ): ArrayBuffer;
  };
};

export function getNativeHost(): NativeHost {
  const host = (globalThis as { __actualNative?: NativeHost }).__actualNative;
  if (!host) {
    throw new Error('The native host is missing: not running in a mobile app');
  }
  return host;
}
