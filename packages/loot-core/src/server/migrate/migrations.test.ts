import * as nativeFs from 'fs';
import * as os from 'os';
import * as path from 'path';

import * as db from '#server/db';

import {
  getAppliedMigrations,
  getMigrationId,
  getMigrationList,
  getPending,
  migrate,
  withMigrationsDir,
} from './migrations';

function getDb() {
  const database = db.getDatabase();
  if (!database) {
    throw new Error('Expected an open database in migrations test');
  }
  return database;
}

beforeEach(global.emptyDatabase(true));

describe('Migrations', () => {
  test('gets the latest migrations', async () => {
    const applied = await getAppliedMigrations(getDb());
    const available = await getMigrationList(
      __dirname + '/../../mocks/migrations',
    );

    expect(applied.length).toBe(0);
    expect(available).toMatchSnapshot();
    expect(getPending(applied, available)).toMatchSnapshot();
  });

  test('applied migrations are returned in order', async () => {
    const migrationsDir = __dirname + '/../../mocks/migrations';
    return withMigrationsDir(migrationsDir, async () => {
      await migrate(getDb());

      const migrations = await getAppliedMigrations(getDb());
      const expected = (await getMigrationList(migrationsDir)).map(
        getMigrationId,
      );
      expect(expected.length).toBeGreaterThan(0);
      expect(migrations).toEqual(expected);
    });
  });

  test('checks if there are unknown migrations', async () => {
    return withMigrationsDir(
      __dirname + '/../../mocks/migrations',
      async () => {
        // Insert a random migration id
        db.runQuery('INSERT INTO __migrations__ (id) VALUES (1000)');

        try {
          await migrate(getDb());
        } catch (e) {
          if (!(e instanceof Error)) {
            throw e;
          }
          expect(e.message).toBe('out-of-sync-migrations');
          return;
        }
        expect('should never reach here').toBe(null);
      },
    );
  });

  test('tolerates migrations applied by a newer version of the app', async () => {
    return withMigrationsDir(
      __dirname + '/../../mocks/migrations',
      async () => {
        await migrate(getDb());

        // Simulate a migration applied by a newer version of the app
        // (its id is newer than anything this version knows about)
        db.runQuery('INSERT INTO __migrations__ (id) VALUES (9999999999999)');

        // Should not throw
        await migrate(getDb());

        const applied = await getAppliedMigrations(getDb());
        expect(applied).toContain(9999999999999);
      },
    );
  });

  test('rejects a newer unknown migration when a known one is missing', async () => {
    return withMigrationsDir(
      __dirname + '/../../mocks/migrations',
      async () => {
        // A database that skipped known migrations but somehow contains
        // one from a newer version — impossible via any legitimate flow
        // (append-only migrations mean the newer version knew ours too),
        // so it must be treated as corrupt, not migrated further
        db.runQuery('INSERT INTO __migrations__ (id) VALUES (1508717984291)');
        db.runQuery('INSERT INTO __migrations__ (id) VALUES (9999999999999)');

        await expect(migrate(getDb())).rejects.toThrow(
          'out-of-sync-migrations',
        );
      },
    );
  });

  test('applies a pending migration whose id sorts below an applied one', async () => {
    const dir = nativeFs.mkdtempSync(
      path.join(os.tmpdir(), 'interleaved-migrations-'),
    );
    try {
      nativeFs.writeFileSync(
        path.join(dir, '1790000000001_a.sql'),
        'CREATE TABLE interleave_a (id TEXT PRIMARY KEY);',
      );
      nativeFs.writeFileSync(
        path.join(dir, '1790000000003_c.sql'),
        'CREATE TABLE interleave_c (id TEXT PRIMARY KEY);',
      );
      await withMigrationsDir(dir, async () => {
        await migrate(getDb());
      });

      // A later release ships a migration authored earlier: its id
      // sorts between two already-applied ones. The upgrade must treat
      // it as pending, not as an out-of-sync database.
      nativeFs.writeFileSync(
        path.join(dir, '1790000000002_b.sql'),
        'CREATE TABLE interleave_b (id TEXT PRIMARY KEY);',
      );
      await withMigrationsDir(dir, async () => {
        await migrate(getDb());
      });

      const applied = await getAppliedMigrations(getDb());
      expect(applied).toContain(1790000000002);
      const desc = await db.first<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE name = 'interleave_b'",
      );
      expect(desc?.name).toBe('interleave_b');
    } finally {
      nativeFs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('rejects a migrated database when no migrations exist on disk', async () => {
    await withMigrationsDir(__dirname + '/../../mocks/migrations', async () => {
      await migrate(getDb());
    });

    // An empty migrations directory — a broken install must not pass
    // validation just because every applied id looks unknown
    const dir = nativeFs.mkdtempSync(
      path.join(os.tmpdir(), 'empty-migrations-'),
    );
    try {
      await withMigrationsDir(dir, async () => {
        await expect(migrate(getDb())).rejects.toThrow(
          'out-of-sync-migrations',
        );
      });
    } finally {
      nativeFs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('app runs database migrations', async () => {
    return withMigrationsDir(
      __dirname + '/../../mocks/migrations',
      async () => {
        let desc = await db.first<{ sql: string }>(
          "SELECT * FROM sqlite_master WHERE name = 'poop'",
        );
        expect(desc).toBe(null);

        await migrate(getDb());

        desc = await db.first<{ sql: string }>(
          "SELECT * FROM sqlite_master WHERE name = 'poop'",
        );
        expect(desc).toBeDefined();
        if (!desc) {
          throw new Error('Expected migrated table definition');
        }
        expect(desc.sql.indexOf('is_income')).toBe(-1);
        expect(desc.sql.indexOf('is_expense')).not.toBe(-1);
      },
    );
  });
});
