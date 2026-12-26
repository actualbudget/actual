import { logger } from '#platform/server/log';

// Errors the storage layer raises while opening a budget's database. The
// budget loader maps them to user-facing error codes. Kept free of wasm
// imports so every platform module can re-export them.

// The user sees one generic message for every cause, so the cause is
// logged here, where the error is raised, for the console to tell them
// apart
export class BudgetInUseError extends Error {
  constructor(path: string, reason: string) {
    super(`The database at ${path} is in use: ${reason}`);
    this.name = 'BudgetInUseError';
    logger.warn('sqlite storage: budget in use', path, reason);
  }
}

export class StorageMigrationError extends Error {
  constructor(path: string, cause: unknown) {
    super(`Moving the database at ${path} to the new storage failed`);
    this.name = 'StorageMigrationError';
    this.cause = cause;
  }
}

export class StorageUnavailableError extends Error {
  constructor(reason: string) {
    super(`No usable browser storage: ${reason}`);
    this.name = 'StorageUnavailableError';
  }
}

// The bytes are in an OPFS pool and this worker runs without OPFS: the
// browser has none for this page, or refused it when the worker started.
// Unlike the other unavailable cases a reload changes nothing, and the
// budget can be given up on this device, so it is told apart. `code` is
// what the client receives
export class OpfsUnavailableError extends StorageUnavailableError {
  readonly code = 'opfs-unavailable';

  constructor(path: string) {
    super(`${path} is stored in OPFS, which is not available here`);
    this.name = 'OpfsUnavailableError';
  }
}

// The browser no longer has the bytes of a file its marker says it holds.
// Unlike storage that is out of reach, nothing brings them back
export class StorageLostError extends Error {
  constructor(path: string) {
    super(`The browser no longer holds the database at ${path}`);
    this.name = 'StorageLostError';
  }
}

// A flush can fail after SQLite has applied the changes in memory.
export class StorageWriteError extends Error {
  readonly code = 'storage-write-failed';

  constructor(paths: string[]) {
    super('sqlite storage: not written: ' + paths.join(', '));
    this.name = 'StorageWriteError';
  }
}
