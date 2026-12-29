import { getNativeHost } from '#platform/server/jsc/native';

import { normalise } from './normalise';
import { regexp } from './regexp';
import { createTransactions } from './transactions';
import type { Database, SqlParam, Statement } from './types';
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

// sqlite for the backend running natively inside the mobile apps: the
// sqlite3 bundled with the app, on plain files in the app's container, reached through
// synchronous functions the native host provides. The opaque `Database`
// and `Statement` handles are the host's pointers.

function asNative(handle: Database | Statement): number {
  return handle as unknown as number;
}

// Which database each prepared statement belongs to. The backend drops its
// cache of statements when a budget closes without finalizing them, and one
// left behind keeps its connection open for good.
const statementDatabases = new Map<number, number>();

export function prepare(db: Database, sql: string): Statement {
  const statement = getNativeHost().sqlite.prepare(asNative(db), sql);
  statementDatabases.set(statement, asNative(db));
  return statement as unknown as Statement;
}

export function finalizeStatement(statement: Statement) {
  statementDatabases.delete(asNative(statement));
  getNativeHost().sqlite.finalize(asNative(statement));
}

export function runQuery(
  db: Database,
  sql: string | Statement,
  params?: SqlParam[],
  fetchAll?: false,
): { changes: unknown };
export function runQuery<T>(
  db: Database,
  sql: string | Statement,
  params: SqlParam[],
  fetchAll: true,
): T[];
export function runQuery<T>(
  db: Database,
  sql: string | Statement,
  params: SqlParam[] = [],
  fetchAll = false,
): T[] | { changes: unknown } {
  verifyParamTypes(sql, params);
  const { sqlite } = getNativeHost();

  // The host resets a statement and clears its bindings after every use,
  // so a cached one is ready for its next call
  const statement =
    typeof sql === 'string' ? sqlite.prepare(asNative(db), sql) : asNative(sql);
  try {
    if (fetchAll) {
      return sqlite.all(statement, params) as T[];
    }
    return { changes: sqlite.run(statement, params) };
  } finally {
    if (typeof sql === 'string') {
      sqlite.finalize(statement);
    }
  }
}

export function execQuery(db: Database, sql: string) {
  getNativeHost().sqlite.exec(asNative(db), sql);
}

export const { transaction, asyncTransaction } = createTransactions(execQuery);

export async function openDatabase(
  pathOrBuffer?: string | Uint8Array,
): Promise<Database> {
  const { sqlite } = getNativeHost();
  let db: number;
  if (pathOrBuffer == null) {
    db = sqlite.open(':memory:');
  } else if (typeof pathOrBuffer !== 'string') {
    db = sqlite.openBytes(pathOrBuffer);
  } else {
    db = sqlite.open(pathOrBuffer);
    if (pathOrBuffer !== ':memory:') {
      // The rollback journal keeps the database whole in its one file
      // between transactions; backups, exports and uploads read that file
      // as it is. WAL commits faster but would leave recent changes in a
      // side file those would miss.
      sqlite.exec(
        db,
        `
          PRAGMA journal_mode=TRUNCATE;
          PRAGMA synchronous=NORMAL;
          PRAGMA temp_store=MEMORY;
          PRAGMA cache_size=-64000;
        `,
      );
    }
  }

  // Unicode-aware LOWER, UPPER and LIKE, plus REGEXP and NORMALISE: this
  // sqlite has no ICU, and the app's queries rely on these names
  sqlite.defineFunction(db, 'UNICODE_LOWER', 1, value =>
    typeof value === 'string' ? value.toLowerCase() : value,
  );
  sqlite.defineFunction(db, 'UNICODE_UPPER', 1, value =>
    typeof value === 'string' ? value.toUpperCase() : value,
  );
  sqlite.defineFunction(db, 'UNICODE_LIKE', 2, (pattern, value) =>
    unicodeLike(asText(pattern), asText(value)),
  );
  sqlite.defineFunction(db, 'REGEXP', 2, (pattern, text) =>
    regexp(asText(pattern), asText(text)),
  );
  sqlite.defineFunction(db, 'NORMALISE', 1, value => normalise(asText(value)));
  return db as unknown as Database;
}

// SQL functions take text; a number argument reads as its text, as it
// would in sqlite
function asText(value: string | number | null): string | null {
  return value === null ? null : String(value);
}

export function closeDatabase(db: Database) {
  const { sqlite } = getNativeHost();
  for (const [statement, database] of statementDatabases) {
    if (database === asNative(db)) {
      statementDatabases.delete(statement);
      sqlite.finalize(statement);
    }
  }
  sqlite.close(asNative(db));
}

export async function exportDatabase(db: Database): Promise<Uint8Array> {
  return new Uint8Array(getNativeHost().sqlite.serialize(asNative(db)));
}
