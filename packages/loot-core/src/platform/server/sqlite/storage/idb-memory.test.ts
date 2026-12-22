import 'fake-indexeddb/auto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import * as idb from '#platform/server/indexeddb';
import {
  closeDatabase,
  execQuery,
  exportDatabase,
  openDatabase,
  runQuery,
  transaction,
} from '#platform/server/sqlite';
import { runMutator } from '#server/mutators';

import * as absurdMigration from './absurd-migration';
import {
  BudgetInUseError,
  OpfsUnavailableError,
  StorageMigrationError,
  StorageUnavailableError,
  StorageWriteError,
} from './errors';
import * as filesStore from './files-store';
import {
  getSqliteFileRow,
  putSqliteFileRow,
  putSqliteFileRowIfRev,
} from './files-store';
import { createMemoryIdbStore, isByteContents } from './idb-memory';
import { legacyDatabaseName } from './paths';
import {
  holdLegacyConnection,
  initWasmEngine,
  listIndexedDbNames,
  resetIndexedDb,
  seedLegacyDatabase,
  sleep,
  writeToLegacyDatabase,
} from './test-helpers';

import { getSqliteStore, setSqliteStore } from './index';

const sendMock = vi.hoisted(() => vi.fn());
vi.mock('#platform/server/connection', () => ({ send: sendMock }));

const PATH = '/documents/Actual/budget-one/db.sqlite';
const SCHEMA =
  'CREATE TABLE __migrations__ (id INTEGER PRIMARY KEY); CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT);';

beforeAll(() => initWasmEngine());

beforeEach(async () => {
  await resetIndexedDb();
  sendMock.mockClear();
  setSqliteStore(createMemoryIdbStore({ debounceMs: 30, maxDirtyMs: 200 }));
});

async function rowBytes(path: string): Promise<Uint8Array | null> {
  const row = await getSqliteFileRow(path);
  return row && isByteContents(row.contents) ? row.contents : null;
}

// Closes the path with its write failing, so the store keeps the snapshot
async function strandSnapshot(value: string) {
  const db = await openDatabase(PATH);
  execQuery(db, SCHEMA);
  runQuery(db, 'INSERT INTO t (v) VALUES (?)', [value]);
  const setSpy = vi
    .spyOn(idb, 'set')
    .mockRejectedValueOnce(new Error('quota exceeded'));
  try {
    closeDatabase(db);
    await getSqliteStore().readFile(PATH);
    expect(setSpy).toHaveBeenCalledTimes(1);
  } finally {
    setSpy.mockRestore();
  }
}

describe('IndexedDB in-memory store', () => {
  it('persists a mutation before reporting it as complete', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    await getSqliteStore().flush();

    await runMutator(async () => {
      runQuery(db, "INSERT INTO t (v) VALUES ('saved mutation')");
    });

    const saved = await openDatabase((await rowBytes(PATH)) as Uint8Array);
    expect(runQuery(saved, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'saved mutation' },
    ]);
    closeDatabase(saved);
    closeDatabase(db);
  });

  it('reports a failed mutation flush and lets the next mutation persist', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    await getSqliteStore().flush();
    const setSpy = vi
      .spyOn(idb, 'set')
      .mockRejectedValueOnce(new Error('quota exceeded'));

    try {
      await expect(
        runMutator(async () => {
          runQuery(db, "INSERT INTO t (v) VALUES ('first')");
        }),
      ).rejects.toThrow(/not written/);
    } finally {
      setSpy.mockRestore();
    }

    await runMutator(async () => {
      runQuery(db, "INSERT INTO t (v) VALUES ('second')");
    });
    const saved = await openDatabase((await rowBytes(PATH)) as Uint8Array);
    expect(runQuery(saved, 'SELECT v FROM t ORDER BY id', [], true)).toEqual([
      { v: 'first' },
      { v: 'second' },
    ]);
    closeDatabase(saved);
    closeDatabase(db);
  });

  it('does not report a flush as successful while a transaction is open', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    await getSqliteStore().flush();
    execQuery(db, 'BEGIN');
    runQuery(db, "INSERT INTO t (v) VALUES ('pending transaction')");

    await expect(getSqliteStore().flush()).rejects.toThrow();
    execQuery(db, 'COMMIT');
    await getSqliteStore().flush();
    closeDatabase(db);
  });

  it('creates a database, persists after the debounce and reloads it', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    runQuery(db, "INSERT INTO t (v) VALUES ('hello')");
    expect(await rowBytes(PATH)).toBeNull();

    await vi.waitFor(async () => expect(await rowBytes(PATH)).not.toBeNull());
    expect((await getSqliteFileRow(PATH))?.storage).toBe('memory-idb');
    closeDatabase(db);

    const reopened = await openDatabase(PATH);
    expect(runQuery(reopened, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'hello' },
    ]);
    closeDatabase(reopened);
  });

  it('persists pending writes when the database is closed', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    runQuery(db, "INSERT INTO t (v) VALUES ('closing')");
    closeDatabase(db);
    // No debounce wait: close must have queued the write
    await sleep(10);
    const reopened = await openDatabase(PATH);
    expect(runQuery(reopened, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'closing' },
    ]);
    closeDatabase(reopened);
  });

  it('does not snapshot in the middle of a transaction', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    const before = await vi.waitFor(async () => {
      const bytes = await rowBytes(PATH);
      expect(bytes).not.toBeNull();
      return bytes as Uint8Array;
    });

    execQuery(db, 'BEGIN');
    runQuery(db, "INSERT INTO t (v) VALUES ('uncommitted')");
    // Well past the debounce: still the pre-transaction snapshot
    await sleep(80);
    expect(
      Buffer.from((await rowBytes(PATH)) as Uint8Array).equals(
        Buffer.from(before),
      ),
    ).toBe(true);
    execQuery(db, 'COMMIT');
    const committed = await vi.waitFor(async () => {
      const bytes = (await rowBytes(PATH)) as Uint8Array;
      expect(Buffer.from(bytes).equals(Buffer.from(before))).toBe(false);
      return bytes;
    });
    const after = await openDatabase(committed);
    expect(runQuery(after, 'SELECT count(*) AS n FROM t', [], true)).toEqual([
      { n: 1 },
    ]);
    closeDatabase(after);
    closeDatabase(db);
  });

  it('reads live bytes of an open database and whole files when closed', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    runQuery(db, "INSERT INTO t (v) VALUES ('live')");
    const store = getSqliteStore();
    const live = await openDatabase(await store.readFile(PATH));
    expect(runQuery(live, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'live' },
    ]);
    closeDatabase(live);
    closeDatabase(db);

    await sleep(10);
    const copyPath = '/documents/Actual/budget-two/db.sqlite';
    await store.writeFile(copyPath, await store.readFile(PATH));
    expect(await store.exists(copyPath)).toBe(true);
    const copy = await openDatabase(copyPath);
    expect(runQuery(copy, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'live' },
    ]);
    closeDatabase(copy);

    await store.removeFile(copyPath);
    expect(await store.exists(copyPath)).toBe(false);
  });

  it('flushes the requested file without reporting an unsaved closed file', async () => {
    const store = getSqliteStore();
    const first = await openDatabase(PATH);
    execQuery(first, SCHEMA);
    await store.flush();

    const secondPath = '/documents/Actual/budget-two/db.sqlite';
    const second = await openDatabase(secondPath);
    execQuery(second, SCHEMA);
    await store.flush();

    const setSpy = vi
      .spyOn(idb, 'set')
      .mockRejectedValue(new Error('quota exceeded'));
    try {
      runQuery(first, "INSERT INTO t (v) VALUES ('unsaved')");
      closeDatabase(first);
      await expect(store.flush()).rejects.toThrow(/not written/);
    } finally {
      setSpy.mockRestore();
    }

    runQuery(second, "INSERT INTO t (v) VALUES ('saved')");
    await store.flush(secondPath);
    await expect(store.flush()).rejects.toThrow(/not written/);
    const persisted = await openDatabase((await rowBytes(secondPath))!);
    expect(runQuery(persisted, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'saved' },
    ]);
    closeDatabase(persisted);
    closeDatabase(second);
  });

  it('stops persisting and reports when another tab wrote the file', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    await vi.waitFor(async () => expect(await rowBytes(PATH)).not.toBeNull());

    // Another tab bumps the revision
    const row = await getSqliteFileRow(PATH);
    await putSqliteFileRow({ ...row!, rev: (row?.rev ?? 0) + 5 });

    runQuery(db, "INSERT INTO t (v) VALUES ('conflict')");
    await vi.waitFor(() =>
      expect(sendMock).toHaveBeenCalledWith('fallback-write-error'),
    );
    // A refused snapshot is not durable either
    await expect(getSqliteStore().flush()).rejects.toThrow(/not written/);
    const persisted = await openDatabase((await rowBytes(PATH)) as Uint8Array);
    expect(
      runQuery(persisted, 'SELECT count(*) AS n FROM t', [], true),
    ).toEqual([{ n: 0 }]);
    closeDatabase(persisted);
    closeDatabase(db);
  });

  it('reports a revision conflict when a database closes during a flush', async () => {
    const store = getSqliteStore();
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    await store.flush(PATH);
    const row = (await getSqliteFileRow(PATH))!;
    const competingRow = { ...row, rev: (row.rev ?? 0) + 1 };
    let releaseWrite!: () => void;
    const writeGate = new Promise<void>(resolve => {
      releaseWrite = resolve;
    });
    const persist = filesStore.putSqliteFileRowIfRev;
    const writeSpy = vi.spyOn(filesStore, 'putSqliteFileRowIfRev');
    writeSpy.mockImplementationOnce(async (...args) => {
      await writeGate;
      return persist(...args);
    });

    try {
      runQuery(db, "INSERT INTO t (v) VALUES ('conflict')");
      const flushing = store.flush(PATH);
      closeDatabase(db);
      const flushingAfterClose = store.flush(PATH);
      const results = Promise.allSettled([flushing, flushingAfterClose]);
      await putSqliteFileRow(competingRow);
      releaseWrite();
      expect(await results).toEqual([
        { status: 'rejected', reason: expect.any(StorageWriteError) },
        { status: 'rejected', reason: expect.any(StorageWriteError) },
      ]);
      await expect(store.flush(PATH)).rejects.toThrow(StorageWriteError);
      await expect(store.flush()).rejects.toThrow(StorageWriteError);
      expect(await getSqliteFileRow(PATH)).toEqual(competingRow);

      const reopened = await openDatabase(PATH);
      expect(runQuery(reopened, 'SELECT v FROM t', [], true)).toEqual([]);
      await expect(store.flush(PATH)).resolves.toBeUndefined();
      closeDatabase(reopened);
    } finally {
      releaseWrite();
      await store.releaseAll();
      writeSpy.mockRestore();
    }
  });

  it('migrates an absurd-sql database on first open and removes it', async () => {
    const source = await openDatabase();
    execQuery(source, SCHEMA);
    runQuery(source, "INSERT INTO t (v) VALUES ('from legacy')");
    const bytes = await exportDatabase(source);
    closeDatabase(source);
    const name = legacyDatabaseName(PATH);
    await seedLegacyDatabase(name, bytes);
    // The legacy filesystem's marker row
    await putSqliteFileRow({ filepath: PATH, contents: '' });

    const db = await openDatabase(PATH);
    expect(runQuery(db, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'from legacy' },
    ]);
    closeDatabase(db);
    await sleep(10);

    expect(await listIndexedDbNames()).not.toContain(name);
    const row = await getSqliteFileRow(PATH);
    expect(row?.storage).toBe('memory-idb');
    expect(ArrayBuffer.isView(row?.contents)).toBe(true);
  });

  it('keeps the absurd-sql copy when what was read differs from it', async () => {
    const source = await openDatabase();
    execQuery(source, SCHEMA);
    runQuery(source, "INSERT INTO t (v) VALUES ('from legacy')");
    const bytes = await exportDatabase(source);
    closeDatabase(source);
    const name = legacyDatabaseName(PATH);
    await seedLegacyDatabase(name, bytes);
    await putSqliteFileRow({ filepath: PATH, contents: '' });
    const comparison = vi
      .spyOn(absurdMigration, 'matchesLegacyDatabase')
      .mockResolvedValueOnce(false);
    try {
      await expect(openDatabase(PATH)).rejects.toBeInstanceOf(
        StorageMigrationError,
      );
    } finally {
      comparison.mockRestore();
    }
    // Nothing was taken over, and the copy is still the budget
    expect(await listIndexedDbNames()).toContain(name);
    expect((await getSqliteFileRow(PATH))?.storage).toBeUndefined();

    // The next open moves it
    const db = await openDatabase(PATH);
    expect(runQuery(db, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'from legacy' },
    ]);
    closeDatabase(db);
    await sleep(10);
    expect(await listIndexedDbNames()).not.toContain(name);
  });

  it.each([
    [
      'holds on to the copy',
      (name: string) => holdLegacyConnection(name, { stubborn: true }),
    ],
    [
      'writes to the copy',
      async (name: string) => {
        await writeToLegacyDatabase(name);
        return undefined;
      },
    ],
  ])(
    'reports the budget in use when a tab on the previous engine %s during the move',
    async (_what, interfere) => {
      const source = await openDatabase();
      execQuery(source, SCHEMA);
      runQuery(source, "INSERT INTO t (v) VALUES ('from legacy')");
      const bytes = await exportDatabase(source);
      closeDatabase(source);
      const name = legacyDatabaseName(PATH);
      await seedLegacyDatabase(name, bytes);
      await putSqliteFileRow({ filepath: PATH, contents: '' });
      // The tab comes back once the copy has been read
      const readLegacy = absurdMigration.readLegacyDatabaseBytes;
      let other: IDBDatabase | undefined;
      const read = vi
        .spyOn(absurdMigration, 'readLegacyDatabaseBytes')
        .mockImplementationOnce(async (...args) => {
          const result = await readLegacy(...args);
          other = await interfere(name);
          return result;
        });
      try {
        await expect(openDatabase(PATH)).rejects.toBeInstanceOf(
          BudgetInUseError,
        );
      } finally {
        read.mockRestore();
        other?.close();
      }
      // Nothing was taken over, and the copy is still the budget
      expect(await listIndexedDbNames()).toContain(name);
      expect((await getSqliteFileRow(PATH))?.storage).toBeUndefined();
    },
  );

  it('keeps a snapshot whose write on close failed for the next open', async () => {
    await strandSnapshot('rescued');
    // Nothing landed in the row, and the failure was reported
    expect(await rowBytes(PATH)).toBeNull();
    expect(sendMock).toHaveBeenCalledWith('storage-write-failed', {
      path: PATH,
    });

    // The next open continues from the snapshot and writes it
    const reopened = await openDatabase(PATH);
    expect(runQuery(reopened, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'rescued' },
    ]);
    await vi.waitFor(async () => expect(await rowBytes(PATH)).not.toBeNull());
    closeDatabase(reopened);
  });

  it('writes the snapshot again when the write in flight at close fails', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    runQuery(db, "INSERT INTO t (v) VALUES ('in flight')");
    const setSpy = vi
      .spyOn(idb, 'set')
      .mockRejectedValueOnce(new Error('quota exceeded'));
    try {
      // Start the write, then close before it lands
      const flushing = getSqliteStore().flush();
      closeDatabase(db);
      await flushing;
      expect(await rowBytes(PATH)).not.toBeNull();
    } finally {
      setSpy.mockRestore();
    }

    const reopened = await openDatabase(PATH);
    expect(runQuery(reopened, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'in flight' },
    ]);
    closeDatabase(reopened);
  });

  it('lets a written file replace a stranded snapshot', async () => {
    await strandSnapshot('stranded');
    const fresh = await openDatabase();
    execQuery(fresh, SCHEMA);
    runQuery(fresh, "INSERT INTO t (v) VALUES ('written')");
    await getSqliteStore().writeFile(PATH, await exportDatabase(fresh));
    closeDatabase(fresh);

    const reopened = await openDatabase(PATH);
    expect(runQuery(reopened, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'written' },
    ]);
    closeDatabase(reopened);
  });

  it('does not resurrect a stranded snapshot once the file is removed', async () => {
    await strandSnapshot('stranded');
    const store = getSqliteStore();
    await store.removeFile(PATH);
    await expect(store.readFile(PATH)).rejects.toThrow(/does not exist/);

    // A new, empty database
    const reopened = await openDatabase(PATH);
    expect(() => runQuery(reopened, 'SELECT v FROM t', [], true)).toThrow();
    closeDatabase(reopened);
    // Let its first write land before the next test resets the store
    await sleep(10);
  });

  it('hands two concurrent opens of one path the same database', async () => {
    const store = getSqliteStore();
    const [first, second] = await Promise.all([
      store.open(PATH),
      store.open(PATH),
    ]);
    expect(second).toBe(first);
    store.close(PATH, first);
    await sleep(10);
  });

  it('holds the budget lock for reads, writes and removals of closed files', async () => {
    // The legacy filesystem's marker row, so a read looks for absurd-sql
    // data
    await putSqliteFileRow({ filepath: PATH, contents: '' });
    const request = vi.fn(() =>
      Promise.reject(new DOMException('aborted', 'AbortError')),
    );
    Object.defineProperty(navigator, 'locks', {
      value: { request },
      configurable: true,
    });
    try {
      const store = getSqliteStore();
      await expect(store.readFile(PATH)).rejects.toBeInstanceOf(
        BudgetInUseError,
      );
      await expect(
        store.writeFile(PATH, new Uint8Array([1])),
      ).rejects.toBeInstanceOf(BudgetInUseError);
      await expect(store.removeFile(PATH)).rejects.toBeInstanceOf(
        BudgetInUseError,
      );
      // The row was not touched
      expect((await getSqliteFileRow(PATH))?.contents).toBe('');
    } finally {
      Object.defineProperty(navigator, 'locks', {
        value: undefined,
        configurable: true,
      });
    }
  });

  it('discards an open transaction when the database closes', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    execQuery(db, 'BEGIN');
    runQuery(db, "INSERT INTO t (v) VALUES ('uncommitted')");
    closeDatabase(db);
    await sleep(10);

    const reopened = await openDatabase(PATH);
    expect(runQuery(reopened, 'SELECT count(*) AS n FROM t', [], true)).toEqual(
      [{ n: 0 }],
    );
    closeDatabase(reopened);
  });

  it('retries a failed write once without another write', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    const before = await vi.waitFor(async () => {
      const bytes = await rowBytes(PATH);
      expect(bytes).not.toBeNull();
      return bytes as Uint8Array;
    });

    const setSpy = vi
      .spyOn(idb, 'set')
      .mockRejectedValueOnce(new Error('transient'));
    runQuery(db, "INSERT INTO t (v) VALUES ('retried')");
    const after = await vi.waitFor(async () => {
      const bytes = (await rowBytes(PATH)) as Uint8Array;
      expect(Buffer.from(bytes).equals(Buffer.from(before))).toBe(false);
      return bytes;
    });
    expect(setSpy).toHaveBeenCalledTimes(2);
    setSpy.mockRestore();
    const copy = await openDatabase(after);
    expect(runQuery(copy, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'retried' },
    ]);
    closeDatabase(copy);
    closeDatabase(db);
  });

  it('persists a write that returns rows', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    const before = await vi.waitFor(async () => {
      const bytes = await rowBytes(PATH);
      expect(bytes).not.toBeNull();
      return bytes as Uint8Array;
    });

    expect(
      runQuery(
        db,
        "INSERT INTO t (v) VALUES ('returned') RETURNING id",
        [],
        true,
      ),
    ).toEqual([{ id: 1 }]);
    const after = await vi.waitFor(async () => {
      const bytes = (await rowBytes(PATH)) as Uint8Array;
      expect(Buffer.from(bytes).equals(Buffer.from(before))).toBe(false);
      return bytes;
    });
    const copy = await openDatabase(after);
    expect(runQuery(copy, 'SELECT count(*) AS n FROM t', [], true)).toEqual([
      { n: 1 },
    ]);
    closeDatabase(copy);
    closeDatabase(db);
  });

  it('persists what a failing statement left behind', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    const before = await vi.waitFor(async () => {
      const bytes = await rowBytes(PATH);
      expect(bytes).not.toBeNull();
      return bytes as Uint8Array;
    });

    // OR FAIL keeps the first row when the second conflicts
    expect(() =>
      runQuery(
        db,
        "INSERT OR FAIL INTO t (id, v) VALUES (1, 'kept'), (1, 'dup')",
        [],
        false,
      ),
    ).toThrow(/constraint/i);
    const after = await vi.waitFor(async () => {
      const bytes = (await rowBytes(PATH)) as Uint8Array;
      expect(Buffer.from(bytes).equals(Buffer.from(before))).toBe(false);
      return bytes;
    });
    const copy = await openDatabase(after);
    expect(runQuery(copy, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'kept' },
    ]);
    closeDatabase(copy);
    closeDatabase(db);
  });

  it('persists what a failing script left behind', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    const before = await vi.waitFor(async () => {
      const bytes = await rowBytes(PATH);
      expect(bytes).not.toBeNull();
      return bytes as Uint8Array;
    });

    // The first statement is committed before the second fails
    expect(() =>
      execQuery(
        db,
        "INSERT INTO t (v) VALUES ('kept'); INSERT INTO nope VALUES (1);",
      ),
    ).toThrow(/no such table/i);
    const after = await vi.waitFor(async () => {
      const bytes = (await rowBytes(PATH)) as Uint8Array;
      expect(Buffer.from(bytes).equals(Buffer.from(before))).toBe(false);
      return bytes;
    });
    const copy = await openDatabase(after);
    expect(runQuery(copy, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'kept' },
    ]);
    closeDatabase(copy);
    closeDatabase(db);
  });

  it('flushes close writes still in flight', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    runQuery(db, "INSERT INTO t (v) VALUES ('closing')");
    closeDatabase(db);
    await getSqliteStore().flush();
    expect(await rowBytes(PATH)).not.toBeNull();
  });

  it.each([
    { scope: 'one file', path: PATH },
    { scope: 'all files', path: undefined },
  ])('waits for a close retry during a flush of $scope', async ({ path }) => {
    const store = getSqliteStore();
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);

    let finishInitialWrite!: () => void;
    const initialWrite = new Promise<void>(resolve => {
      finishInitialWrite = resolve;
    });
    let finishCloseWrite!: () => void;
    const closeWrite = new Promise<void>(resolve => {
      finishCloseWrite = resolve;
    });
    const setSpy = vi
      .spyOn(idb, 'set')
      .mockImplementationOnce(async () => {
        await initialWrite;
        throw new Error('initial write failed');
      })
      .mockImplementationOnce(async () => {
        await closeWrite;
        throw new Error('close write failed');
      });
    const settled = vi.fn();
    const flushing = store.flush(path);
    void flushing.then(settled, settled);

    try {
      await vi.waitFor(() => expect(setSpy).toHaveBeenCalledTimes(1));
      closeDatabase(db);
      finishInitialWrite();
      await vi.waitFor(() => expect(setSpy).toHaveBeenCalledTimes(2));
      // Let the flush's promise handlers run while the retry is still blocked.
      await sleep(0);
      expect(settled).not.toHaveBeenCalled();

      finishCloseWrite();
      await expect(flushing).rejects.toThrow(StorageWriteError);
      expect(await rowBytes(PATH)).toBeNull();
    } finally {
      finishInitialWrite();
      finishCloseWrite();
      await Promise.allSettled([flushing, store.releaseAll()]);
      setSpy.mockRestore();
    }
  });

  it('coordinates reads, writes and removals with an open in flight', async () => {
    const source = await openDatabase();
    execQuery(source, SCHEMA);
    runQuery(source, "INSERT INTO t (v) VALUES ('from legacy')");
    const bytes = await exportDatabase(source);
    closeDatabase(source);
    await seedLegacyDatabase(legacyDatabaseName(PATH), bytes);
    await putSqliteFileRow({ filepath: PATH, contents: '' });
    const store = getSqliteStore();

    // A read during the migrating open comes from the opened database
    const readLegacy = vi.spyOn(absurdMigration, 'readLegacyDatabaseBytes');
    try {
      const opening = store.open(PATH);
      const read = await openDatabase(await store.readFile(PATH));
      expect(runQuery(read, 'SELECT v FROM t', [], true)).toEqual([
        { v: 'from legacy' },
      ]);
      closeDatabase(read);
      expect(readLegacy).toHaveBeenCalledTimes(1);
      store.close(PATH, await opening);
    } finally {
      readLegacy.mockRestore();
    }

    // A write waits for an open in flight and then refuses as for any open
    // database; a removal waits and then closes and removes it
    const reopening = store.open(PATH);
    await expect(store.writeFile(PATH, bytes)).rejects.toThrow(/open database/);
    store.close(PATH, await reopening);
    const third = store.open(PATH);
    await store.removeFile(PATH);
    await third;
    await expect(store.readFile(PATH)).rejects.toThrow(/does not exist/);
  });

  it('removes several files together, or none of them', async () => {
    const other = '/documents/Actual/budget-two/db.sqlite';
    const store = getSqliteStore();
    await store.writeFile(PATH, new Uint8Array([1]));
    await putSqliteFileRow({ filepath: other, contents: '', storage: 'opfs' });
    await expect(store.removeFiles([PATH, other])).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
    expect(await store.exists(PATH)).toBe(true);

    // Once the other budget is ours too, both go
    await putSqliteFileRow({
      filepath: other,
      contents: new Uint8Array([2]),
      storage: 'memory-idb',
      rev: 1,
    });
    await store.removeFiles([PATH, other]);
    expect(await store.exists(PATH)).toBe(false);
    expect(await store.exists(other)).toBe(false);
  });

  it('leaves the legacy marker and the absurd-sql copy when a file moves back', async () => {
    const store = getSqliteStore();
    await store.writeFile(PATH, new Uint8Array([1]));
    const name = legacyDatabaseName(PATH);
    await seedLegacyDatabase(name, new Uint8Array([1]));

    await store.revertFile(PATH);
    expect(await getSqliteFileRow(PATH)).toEqual({
      filepath: PATH,
      contents: '',
    });
    expect(await listIndexedDbNames()).toContain(name);

    // A plain removal takes the copy with it
    await store.removeFile(PATH);
    expect(await getSqliteFileRow(PATH)).toBeUndefined();
    expect(await listIndexedDbNames()).not.toContain(name);
  });

  it('leaves alone a file another worker has already moved back', async () => {
    // What a finished revert leaves: the legacy marker and its copy. A
    // second revert that listed the file earlier finds them once it has
    // the lock
    await putSqliteFileRow({ filepath: PATH, contents: '' });
    const name = legacyDatabaseName(PATH);
    await seedLegacyDatabase(name, new Uint8Array([1]));

    await getSqliteStore().revertFile(PATH);
    expect(await getSqliteFileRow(PATH)).toEqual({
      filepath: PATH,
      contents: '',
    });
    expect(await listIndexedDbNames()).toContain(name);
  });

  it('waits out a slow hand-over before it reports the budget in use', async () => {
    // A lock that is never granted, and gives up only when told to
    const request = vi.fn(
      (_name: string, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    Object.defineProperty(navigator, 'locks', {
      value: { request },
      configurable: true,
    });
    vi.useFakeTimers();
    try {
      let outcome = 'waiting';
      const opening = getSqliteStore().open(PATH);
      opening.then(
        () => {
          outcome = 'opened';
        },
        () => {
          outcome = 'refused';
        },
      );
      // A leaving leader gets three seconds to save and let go
      await vi.advanceTimersByTimeAsync(3000);
      expect(outcome).toBe('waiting');

      await vi.advanceTimersByTimeAsync(7000);
      await expect(opening).rejects.toBeInstanceOf(BudgetInUseError);
    } finally {
      vi.useRealTimers();
      Object.defineProperty(navigator, 'locks', {
        value: undefined,
        configurable: true,
      });
    }
  });

  it('writes a row only at the revision it expects', async () => {
    await putSqliteFileRow({ filepath: PATH, contents: '', rev: 1 });
    const next = { filepath: PATH, contents: new Uint8Array([1]), rev: 2 };
    expect(await putSqliteFileRowIfRev(next, 1)).toBe(true);
    expect(await putSqliteFileRowIfRev({ ...next, rev: 3 }, 1)).toBe(false);
    expect((await getSqliteFileRow(PATH))?.rev).toBe(2);
  });

  it('reports files it could not write when flushed', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    await vi.waitFor(async () => expect(await rowBytes(PATH)).not.toBeNull());
    const setSpy = vi
      .spyOn(idb, 'set')
      .mockRejectedValue(new Error('quota exceeded'));
    const store = getSqliteStore();
    try {
      runQuery(db, "INSERT INTO t (v) VALUES ('stuck')");
      await expect(store.flush()).rejects.toThrow(/not written/);
    } finally {
      setSpy.mockRestore();
    }

    await store.flush();
    const copy = await openDatabase((await rowBytes(PATH)) as Uint8Array);
    expect(runQuery(copy, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'stuck' },
    ]);
    closeDatabase(copy);
    closeDatabase(db);
  });

  it('drops a stranded snapshot the row has moved past', async () => {
    await strandSnapshot('stranded');
    // Another worker wrote the file meanwhile
    const source = await openDatabase();
    execQuery(source, SCHEMA);
    runQuery(source, "INSERT INTO t (v) VALUES ('from elsewhere')");
    await putSqliteFileRow({
      filepath: PATH,
      contents: await exportDatabase(source),
      storage: 'memory-idb',
      rev: 9,
    });
    closeDatabase(source);

    const reopened = await openDatabase(PATH);
    expect(runQuery(reopened, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'from elsewhere' },
    ]);
    closeDatabase(reopened);
  });

  it('reads and moves back the row another worker wrote, not a snapshot it moved past', async () => {
    await strandSnapshot('stranded');
    const source = await openDatabase();
    execQuery(source, SCHEMA);
    runQuery(source, "INSERT INTO t (v) VALUES ('from elsewhere')");
    await putSqliteFileRow({
      filepath: PATH,
      contents: await exportDatabase(source),
      storage: 'memory-idb',
      rev: 9,
    });
    closeDatabase(source);
    const store = getSqliteStore();

    const read = await openDatabase(await store.readFile(PATH));
    expect(runQuery(read, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'from elsewhere' },
    ]);
    closeDatabase(read);

    await store.revertFile(PATH);
    const back = await openDatabase(
      (await absurdMigration.readLegacyDatabaseBytes(PATH)) as Uint8Array,
    );
    expect(runQuery(back, 'SELECT v FROM t', [], true)).toEqual([
      { v: 'from elsewhere' },
    ]);
    closeDatabase(back);
  });

  it('refuses a new file another worker created meanwhile', async () => {
    const lookup = vi
      .spyOn(absurdMigration, 'readLegacyDatabaseBytes')
      .mockImplementation(async () => {
        // Lands between this worker's row read and its marker write
        await putSqliteFileRow({
          filepath: PATH,
          contents: new Uint8Array([1]),
          storage: 'memory-idb',
          rev: 1,
        });
        return null;
      });
    try {
      await expect(openDatabase(PATH)).rejects.toBeInstanceOf(BudgetInUseError);
    } finally {
      lookup.mockRestore();
    }
    expect((await getSqliteFileRow(PATH))?.rev).toBe(1);
  });

  it('reports a write that failed for good', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    await vi.waitFor(async () => expect(await rowBytes(PATH)).not.toBeNull());
    const setSpy = vi
      .spyOn(idb, 'set')
      .mockRejectedValue(new Error('quota exceeded'));
    try {
      runQuery(db, "INSERT INTO t (v) VALUES ('lost')");
      // Not on the first failure, which gets a retry, but on the second
      await vi.waitFor(() =>
        expect(sendMock).toHaveBeenCalledWith('storage-write-failed', {
          path: PATH,
        }),
      );
      expect(setSpy).toHaveBeenCalledTimes(2);
    } finally {
      setSpy.mockRestore();
    }
    closeDatabase(db);
    await sleep(10);
  });

  it('refuses a database held in OPFS rather than shadow or take it over', async () => {
    await putSqliteFileRow({ filepath: PATH, contents: '', storage: 'opfs' });
    await expect(openDatabase(PATH)).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
    await expect(
      getSqliteStore().writeFile(PATH, new Uint8Array([1])),
    ).rejects.toBeInstanceOf(StorageUnavailableError);
    await expect(getSqliteStore().removeFile(PATH)).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
    // Nothing was written over the marker, and it is still there
    expect(await getSqliteFileRow(PATH)).toMatchObject({
      storage: 'opfs',
      contents: '',
    });
  });

  it('tells a database held in OPFS apart from storage a reload brings back', async () => {
    await putSqliteFileRow({ filepath: PATH, contents: '', storage: 'opfs' });
    const error = await openDatabase(PATH).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(OpfsUnavailableError);
    // What the client is sent to recognise it by
    expect(error).toMatchObject({ code: 'opfs-unavailable' });
  });

  it('gives up a database held in OPFS when asked to, and nothing else', async () => {
    const own = '/documents/Actual/budget-two/db.sqlite';
    const store = getSqliteStore();
    await store.writeFile(own, new Uint8Array([1]));
    await putSqliteFileRow({ filepath: PATH, contents: '', storage: 'opfs' });

    await store.forgetUnreachableFiles?.([PATH, own]);

    // Only the marker went: a file the store holds itself is not given up
    expect(await getSqliteFileRow(PATH)).toBeUndefined();
    expect(Array.from((await rowBytes(own)) ?? [])).toEqual([1]);
    // The path is free again, to be removed and written like any other
    await store.removeFile(PATH);
    await store.writeFile(PATH, new Uint8Array([2]));
    expect(Array.from((await rowBytes(PATH)) ?? [])).toEqual([2]);
  });

  it('keeps transactions working through the facade on file databases', async () => {
    const db = await openDatabase(PATH);
    execQuery(db, SCHEMA);
    expect(() =>
      transaction(db, () => {
        runQuery(db, "INSERT INTO t (id, v) VALUES (1, 'a')");
        runQuery(db, "INSERT INTO t (id, v) VALUES (1, 'b')");
      }),
    ).toThrow(/constraint/i);
    expect(runQuery(db, 'SELECT count(*) AS n FROM t', [], true)).toEqual([
      { n: 0 },
    ]);
    closeDatabase(db);
  });
});
