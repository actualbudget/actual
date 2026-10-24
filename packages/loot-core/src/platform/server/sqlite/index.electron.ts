// @ts-strict-ignore
import SQL from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';

import { getDataDir, readFile, removeFile } from '#platform/server/fs';
import { logger } from '#platform/server/log';

import { normalise } from './normalise';
import { regexp } from './regexp';
import type { FileStoreKind } from './storage/types';
import type {
  Database,
  SqlParam,
  Statement,
  StorageBackend,
  TransactionOptions,
} from './types';
import { unicodeLike } from './unicodeLike';

export type {
  Database,
  SqlParam,
  Statement,
  StorageBackend,
  TransactionOptions,
} from './types';
export {
  BudgetInUseError,
  OpfsUnavailableError,
  StorageLostError,
  StorageMigrationError,
  StorageUnavailableError,
} from './storage/errors';

// Callers hold the opaque handles from `./types`; the native module is the
// only place that knows they are better-sqlite3 objects
function asNative(db: Database): SQL.Database {
  return db as unknown as SQL.Database;
}

function verifyParamTypes(sql, arr) {
  arr.forEach(val => {
    // Byte arrays can come from another realm, including TextEncoder output.
    if (
      typeof val !== 'string' &&
      typeof val !== 'number' &&
      !(
        ArrayBuffer.isView(val) &&
        Object.prototype.toString.call(val) === '[object Uint8Array]'
      ) &&
      val !== null
    ) {
      logger.log(sql, arr);
      throw new Error('Invalid field type ' + val + ' for sql ' + sql);
    }
  });
}

export async function init(_options?: {
  baseURL?: string;
  wasmBinary?: ArrayBuffer | Uint8Array;
  storage?: StorageBackend;
}): Promise<StorageBackend> {
  // No need to initialise on electron; the storage backend only exists on
  // the web, so report the native build as `legacy`
  return 'legacy';
}

export function getStorageBackend(): StorageBackend {
  return 'legacy';
}

export async function flushSqliteStorage(): Promise<void> {
  // Native sqlite writes through to disk
}

export async function releaseSqliteStorage(): Promise<void> {
  // Nothing to release on native sqlite
}

export function resumeSqliteStorage(): void {
  // Nothing was released on native sqlite
}

export async function revertSqliteStorageToLegacy(
  _onlyPath?: string,
): Promise<void> {
  // Only the browser has a legacy storage layout
}

export function getOpfsError(): string | null {
  // Only a browser can refuse its private file system
  return null;
}

export async function forgetUnreachableSqliteFiles(
  _paths: string[],
): Promise<void> {
  // Native sqlite files are always within reach
}

export async function hasMigratedSqliteFiles(
  _kind?: FileStoreKind,
  _exceptPath?: string,
): Promise<boolean> {
  // Only the browser moves files between storage layouts
  return false;
}

// Parity with the browser sqlite backend (which instantiates sql.js from an
// embedded wasm binary). better-sqlite3 has no wasm, so this is a no-op; it
// exists so callers can reference `setWasmBinary` regardless of platform.
export function setWasmBinary(_binary: ArrayBuffer | Uint8Array) {
  // no-op on native sqlite
}

export function prepare(db: Database, sql: string): Statement {
  return asNative(db).prepare(sql) as unknown as Statement;
}

export function finalizeStatement(_statement: Statement) {
  // better-sqlite3 statements are garbage collected; nothing to free.
}

export function runQuery(
  db: Database,
  sql: string | Statement,
  params: SqlParam[] = [],
  fetchAll = false,
) {
  if (params) {
    verifyParamTypes(sql, params);
  }

  let stmt: SQL.Statement;
  try {
    stmt =
      typeof sql === 'string'
        ? asNative(db).prepare(sql)
        : (sql as unknown as SQL.Statement);
  } catch (e) {
    logger.log('error', sql);
    throw e;
  }

  if (fetchAll) {
    try {
      const result = stmt.all(...params);
      return result;
    } catch (e) {
      logger.log('error', sql);
      throw e;
    }
  } else {
    const info = stmt.run(...params);
    return { changes: info.changes, insertId: info.lastInsertRowid };
  }
}

export function execQuery(db: Database, sql: string) {
  asNative(db).exec(sql);
}

export function transaction(
  db: Database,
  fn: () => void,
  { immediate = false }: TransactionOptions = {},
) {
  const run = asNative(db).transaction(fn);
  if (immediate) {
    run.immediate();
  } else {
    run();
  }
}

// **Important**: this is an unsafe function since sqlite executes
// executes statements sequentially. It would be easy for other code
// to run statements in between our transaction and get caught up in
// it. This is rarely used, and only needed for specific cases (like
// batch importing a bunch of data). Don't use this.
let transactionDepth = 0;
export async function asyncTransaction(db: Database, fn: () => Promise<void>) {
  // Support nested transactions by "coalescing" them into the parent
  // one if one is already started
  if (transactionDepth === 0) {
    asNative(db).exec('BEGIN TRANSACTION');
  }
  transactionDepth++;

  try {
    await fn();
  } finally {
    transactionDepth--;
    // We always commit because rollback is more dangerous - any
    // queries that ran *in-between* this async function would be
    // lost. Right now we are only using transactions for speed
    // purposes unfortunately
    if (transactionDepth === 0) {
      asNative(db).exec('COMMIT');
    }
  }
}

export function openDatabase(pathOrBuffer: string | Buffer): Database {
  const db = new SQL(pathOrBuffer);
  // Define Unicode-aware LOWER, UPPER, and LIKE implementation.
  // This is necessary because better-sqlite3 uses SQLite build without ICU support.
  db.function('UNICODE_LOWER', { deterministic: true }, (arg: string | null) =>
    arg?.toLowerCase(),
  );
  db.function('UNICODE_UPPER', { deterministic: true }, (arg: string | null) =>
    arg?.toUpperCase(),
  );
  db.function('UNICODE_LIKE', { deterministic: true }, unicodeLike);
  db.function('REGEXP', { deterministic: true }, regexp);
  db.function('NORMALISE', { deterministic: true }, normalise);
  return db as unknown as Database;
}

export function closeDatabase(db: Database) {
  asNative(db).close();
}

export async function exportDatabase(db: Database) {
  // electron does not support better-sqlite serialize since v21
  // save to file and read in the raw data.
  const name = `${getDataDir()}/backup-for-export-${uuidv4()}.db`;

  await asNative(db).backup(name);

  const data = await readFile(name, 'binary');
  await removeFile(name);

  return data;
}
