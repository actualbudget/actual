// @ts-strict-ignore
import SQL from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';

import { getDataDir, readFile, removeFile } from '#platform/server/fs';
import { logger } from '#platform/server/log';

import { normalise } from './normalise';
import { regexp } from './regexp';
import { createTransactions } from './transactions';
import type {
  Database,
  SqlParam,
  Statement,
  TransactionOptions,
} from './types';
import { unicodeLike } from './unicodeLike';
import { verifyParamTypes } from './verifyParamTypes';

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
export * from './native-storage';

// Callers hold the opaque handles from `./types`; the native module is the
// only place that knows they are better-sqlite3 objects
function asNative(db: Database): SQL.Database {
  return db as unknown as SQL.Database;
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

export const { asyncTransaction } = createTransactions((db, sql) =>
  asNative(db).exec(sql),
);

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
