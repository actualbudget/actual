// @ts-strict-ignore
import { deserializeClock, getClock } from '@actual-app/crdt';
import { v4 as uuidv4 } from 'uuid';

import { expectSnapshotWithDiffer } from '#mocks/util';
import * as connection from '#platform/server/connection';
import * as fs from '#platform/server/fs';
import { logger } from '#platform/server/log';
import * as sqlite from '#platform/server/sqlite';
import * as monthUtils from '#shared/months';

import * as budgetActions from './budget/actions';
import * as budget from './budget/base';
import * as cloudStorage from './cloud-storage';
import * as db from './db';
import { FileUploadError, SyncError } from './errors';
import { handlers, lib } from './main';
import {
  disableGlobalMutations,
  enableGlobalMutations,
  runHandler,
  runMutator,
} from './mutators';
import * as post from './post';
import * as prefs from './prefs';
import * as sheet from './sheet';
import {
  batchMessages,
  checkSyncingMode,
  scheduleFullSync,
  setSyncingMode,
} from './sync';
import { safeUnzip } from './util/zip';

vi.mock('./post');

beforeEach(async () => {
  await global.emptyDatabase()();
  disableGlobalMutations();
});

afterEach(async () => {
  await runHandler(handlers['close-budget']);
  connection.resetEvents();
  enableGlobalMutations();
  global.currentMonth = null;
});

async function createTestBudget(name) {
  const templatePath = fs.join(__dirname, '/../mocks/files', name);
  const budgetPath = fs.join(__dirname, '/../mocks/files/budgets/test-budget');
  fs._setDocumentDir(fs.join(budgetPath, '..'));

  await fs.mkdir(budgetPath);
  await fs.copyFile(
    fs.join(templatePath, 'metadata.json'),
    fs.join(budgetPath, 'metadata.json'),
  );
  await fs.copyFile(
    fs.join(templatePath, 'db.sqlite'),
    fs.join(budgetPath, 'db.sqlite'),
  );
}

describe('Budgets', () => {
  afterEach(async () => {
    fs._setDocumentDir(null);
    const budgetPath = fs.join(
      __dirname,
      '/../mocks/files/budgets/test-budget',
    );

    if (await fs.exists(budgetPath)) {
      await fs.removeDirRecursively(budgetPath);
    }
  });

  test('budget is successfully loaded', async () => {
    await createTestBudget('default-budget-template');

    // Grab the clock to compare later
    await db.openDatabase('test-budget');
    const row = await db.first<db.DbClockMessage>(
      'SELECT * FROM messages_clock',
    );

    const { error } = await runHandler(handlers['load-budget'], {
      id: 'test-budget',
    });
    expect(error).toBe(undefined);

    // Make sure the prefs were loaded
    expect(prefs.getPrefs().id).toBe('test-budget');

    // Make sure the clock has been loaded
    expect(getClock()).toEqual(deserializeClock(row.clock));
  });

  test('a second request for the budget being loaded waits for that load', async () => {
    await createTestBudget('default-budget-template');

    // Prefs are read before the database opens, so the budget looks loaded
    // while its open is still running (slow when the storage moves a budget
    // over); a tab joining then must not be answered before it is
    let finishOpen: (() => void) | undefined;
    const openGate = new Promise<void>(resolve => {
      finishOpen = resolve;
    });
    const openDatabase = db.openDatabase;
    const openSpy = vi
      .spyOn(db, 'openDatabase')
      .mockImplementation(async id => {
        await openGate;
        return openDatabase(id);
      });
    try {
      const first = runHandler(handlers['load-budget'], { id: 'test-budget' });
      await vi.waitFor(() => expect(openSpy).toHaveBeenCalledTimes(1));
      expect(prefs.getPrefs().id).toBe('test-budget');

      let isSecondSettled = false;
      const second = runHandler(handlers['load-budget'], {
        id: 'test-budget',
      }).finally(() => {
        isSecondSettled = true;
      });
      await new Promise(resolve => setTimeout(resolve, 20));
      expect(isSecondSettled).toBe(false);

      finishOpen?.();
      expect((await first).error).toBe(undefined);
      expect((await second).error).toBe(undefined);
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(db.getDatabase()).not.toBe(null);
    } finally {
      openSpy.mockRestore();
    }
  });

  describe('a budget the browser keeps out of reach', () => {
    const budgetDir = fs.join(__dirname, '/../mocks/files/budgets/test-budget');
    const unreachable = () =>
      new sqlite.OpfsUnavailableError(fs.join(budgetDir, 'db.sqlite'));

    test('is told apart from one a reload brings back', async () => {
      await createTestBudget('default-budget-template');
      const openSpy = vi
        .spyOn(db, 'openDatabase')
        .mockRejectedValue(unreachable());
      const errorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => null);
      try {
        const { error } = await runHandler(handlers['load-budget'], {
          id: 'test-budget',
        });
        expect(error).toBe('opfs-unavailable');
      } finally {
        openSpy.mockRestore();
        errorSpy.mockRestore();
      }
    });

    test('is deleted nowhere until the caller agrees to give the copy up', async () => {
      await createTestBudget('default-budget-template');
      const openSpy = vi
        .spyOn(db, 'openDatabase')
        .mockRejectedValue(unreachable());
      const removeFromServer = vi
        .spyOn(cloudStorage, 'removeFile')
        .mockResolvedValue(undefined);
      const forget = vi.spyOn(sqlite, 'forgetUnreachableSqliteFiles');
      try {
        expect(
          await runHandler(handlers['delete-budget'], {
            id: 'test-budget',
            cloudFileId: 'cloud-id',
          }),
        ).toBe('opfs-unavailable');
        expect(removeFromServer).not.toHaveBeenCalled();
        expect(forget).not.toHaveBeenCalled();
        expect(await fs.exists(budgetDir)).toBe(true);

        expect(
          await runHandler(handlers['delete-budget'], {
            id: 'test-budget',
            shouldAbandonUnreachable: true,
          }),
        ).toBe('ok');
        expect(forget).toHaveBeenCalledWith([fs.join(budgetDir, 'db.sqlite')]);
        expect(removeFromServer).not.toHaveBeenCalled();
        expect(await fs.exists(budgetDir)).toBe(false);
      } finally {
        openSpy.mockRestore();
        removeFromServer.mockRestore();
        forget.mockRestore();
      }
    });

    test('is deleted like any other once the browser has lost it', async () => {
      await createTestBudget('default-budget-template');
      const openSpy = vi
        .spyOn(db, 'openDatabase')
        .mockRejectedValue(
          new sqlite.StorageLostError(fs.join(budgetDir, 'db.sqlite')),
        );
      try {
        expect(
          await runHandler(handlers['delete-budget'], { id: 'test-budget' }),
        ).toBe('ok');
        expect(await fs.exists(budgetDir)).toBe(false);
      } finally {
        openSpy.mockRestore();
      }
    });

    test('does not change what happens to a budget that fails to open otherwise', async () => {
      await createTestBudget('default-budget-template');
      const openSpy = vi
        .spyOn(db, 'openDatabase')
        .mockRejectedValue(new Error('cannot open'));
      const removeFromServer = vi
        .spyOn(cloudStorage, 'removeFile')
        .mockResolvedValue(undefined);
      try {
        expect(
          await runHandler(handlers['delete-budget'], {
            id: 'test-budget',
            cloudFileId: 'cloud-id',
            shouldAbandonUnreachable: true,
          }),
        ).toBe('fail');
        expect(removeFromServer).toHaveBeenCalledWith('cloud-id');
        expect(await fs.exists(budgetDir)).toBe(true);
      } finally {
        openSpy.mockRestore();
        removeFromServer.mockRestore();
      }
    });

    test('fails a duplicate with the reason the client can explain', async () => {
      await createTestBudget('default-budget-template');
      const copySpy = vi
        .spyOn(fs, 'copyFile')
        .mockRejectedValue(
          new Error('Failed to copy file', { cause: unreachable() }),
        );
      try {
        await expect(
          runHandler(handlers['duplicate-budget'], {
            id: 'test-budget',
            newName: 'Copy of test budget',
            cloudSync: false,
            open: 'none',
          }),
        ).rejects.toMatchObject({ code: 'opfs-unavailable' });
        // Nothing of the copy is left behind
        const budgets = await fs.listDir(fs.join(budgetDir, '..'));
        expect(budgets.filter(name => !name.startsWith('.'))).toEqual([
          'test-budget',
        ]);
      } finally {
        copySpy.mockRestore();
      }
    });
  });

  test('budget detects out of sync migrations', async () => {
    await createTestBudget('default-budget-template');

    await db.openDatabase('test-budget');
    db.runQuery('INSERT INTO __migrations__ (id) VALUES (1000)');

    const spy = vi.spyOn(console, 'warn').mockImplementation(() => null);

    const { error } = await runHandler(handlers['load-budget'], {
      id: 'test-budget',
    });
    // There should be an error and the budget should be unloaded
    expect(error).toBe('out-of-sync-migrations');
    expect(db.getDatabase()).toBe(null);
    expect(prefs.getPrefs()).toEqual({});

    spy.mockRestore();
  });

  test('switching the budget type leaves no goals of the old type in the spreadsheet cache', async () => {
    await createTestBudget('default-budget-template');
    const { error } = await runHandler(handlers['load-budget'], {
      id: 'test-budget',
    });
    expect(error).toBe(undefined);

    const { id: incomeId } = await db.first<Pick<db.DbCategory, 'id'>>(
      'SELECT id FROM categories WHERE is_income = 1 AND tombstone = 0',
    );
    const month = monthUtils.currentMonth();
    const sheetName = monthUtils.sheetForMonth(month);
    const dbMonth = parseInt(month.replace('-', ''));
    const setBudgetType = (type: string) =>
      db.runQuery(
        "INSERT OR REPLACE INTO preferences (id, value) VALUES ('budgetType', ?)",
        [type],
      );

    setBudgetType('tracking');
    db.runQuery(
      'INSERT INTO reflect_budgets (id, month, category, amount, goal) VALUES (?, ?, ?, ?, ?)',
      [`${dbMonth}-${incomeId}`, dbMonth, incomeId, 0, 50000],
    );

    // Tests run without the spreadsheet cache, so reopen the budget's
    // spreadsheet the way the app does, with the cache
    const log = vi.spyOn(logger, 'log');
    async function reopenSpreadsheet() {
      vi.stubEnv('NODE_ENV', 'production');
      try {
        await sheet.reloadSpreadsheet(db);
      } finally {
        vi.unstubAllEnvs();
      }
      sheet.get().meta().budgetType = budgetActions.isTrackingBudget()
        ? 'tracking'
        : 'envelope';
      await budget.createAllBudgets();
    }

    await reopenSpreadsheet();
    expect(sheet.getCellValue(sheetName, `goal-${incomeId}`)).toBe(50000);

    // What a synced switch to envelope does
    setBudgetType('envelope');
    await budget.setType('envelope');
    expect(sheet.get().getCellValueLoose(sheetName, `goal-${incomeId}`)).toBe(
      null,
    );

    log.mockClear();
    await reopenSpreadsheet();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('Loaded spreadsheet from cache'),
    );
    expect(sheet.get().getCellValueLoose(sheetName, `goal-${incomeId}`)).toBe(
      null,
    );
    log.mockRestore();
  });

  test('recomputes legacy rollover outside a dirty cache rebuild range on reopen', async () => {
    global.currentMonth = '2028-01';
    await createTestBudget('default-budget-template');
    await db.openDatabase('test-budget');
    db.runQuery('DELETE FROM transactions');
    await runHandler(handlers['load-budget'], { id: 'test-budget' });
    try {
      global.stepForwardInTime(getClock().timestamp.millis());
      const food = (await db.getCategories()).find(c => c.name === 'Food');
      const [account] = await db.getAccounts();
      await runMutator(async () => {
        await budgetActions.setCategoryCarryover({
          startMonth: '2028-01',
          category: food.id,
          flag: false,
        });
        await db.insertTransaction({
          account: account.id,
          category: food.id,
          date: '2028-01-02',
          amount: -2000,
        });
      });
      vi.stubEnv('NODE_ENV', 'development');
      await sheet.reloadSpreadsheet(db);
      await budget.createAllBudgets();
      sheet.unloadSpreadsheet();

      // A legacy runtime committed the peer flag, then stopped before updating
      // its cached effective rollover. Unknown stored/chain cells were retained.
      db.runQuery(
        'UPDATE zero_budgets SET carryover = 1 WHERE month = 202801 AND category = ?',
        [food.id],
      );
      const cache = await sqlite.openDatabase(
        db.getDatabasePath().replace(/db.sqlite$/, 'cache.sqlite'),
      );
      sqlite.runQuery(cache, 'DELETE FROM kvcache_key');
      sqlite.closeDatabase(cache);

      // The first upgraded open only builds through January 2027. Loading all
      // saved inputs must not make the old January 2028 effective value trusted.
      global.currentMonth = '2026-01';
      await sheet.loadSpreadsheet(db);
      await budget.createAllBudgets();
      sheet.unloadSpreadsheet();
      global.currentMonth = '2028-01';
      await sheet.loadSpreadsheet(db);
      await budget.createAllBudgets();
      const january = await handlers['envelope-budget-month']({
        month: '2028-01',
      });
      const february = await handlers['api/budget-month']({ month: '2028-02' });
      expect({
        rollover: january.find(
          c => c.name === 'budget202801!carryover-' + food.id,
        ).value,
        balance: february.categoryGroups
          .flatMap(g => g.categories)
          .find(c => c.id === food.id).balance,
      }).toEqual({ rollover: true, balance: -2000 });
    } finally {
      vi.unstubAllEnvs();
      global.resetTime();
    }
  }, 20_000);

  test('rebuilds cached boolean rollover inputs before opening a budget', async () => {
    global.currentMonth = '2026-01';
    await createTestBudget('default-budget-template');
    await db.openDatabase('test-budget');
    db.runQuery('DELETE FROM transactions');
    await runHandler(handlers['load-budget'], { id: 'test-budget' });
    try {
      global.stepForwardInTime(getClock().timestamp.millis());
      const categories = await db.getCategories();
      const food = categories.find(c => c.name === 'Food');
      const income = categories.find(c => c.name === 'Income');
      const [account] = await db.getAccounts();

      await runMutator(async () => {
        await budgetActions.setBudget({
          month: '2026-01',
          category: food.id,
          amount: 1000,
        });
        await budgetActions.setCategoryCarryover({
          startMonth: '2026-01',
          category: food.id,
          flag: false,
        });
        await db.insertTransaction({
          account: account.id,
          category: income.id,
          date: '2026-01-01',
          amount: 10000,
        });
        await db.insertTransaction({
          account: account.id,
          category: food.id,
          date: '2026-01-02',
          amount: -3000,
        });
      });

      vi.stubEnv('NODE_ENV', 'development');
      await sheet.reloadSpreadsheet(db);
      await budget.createAllBudgets();
      sheet.unloadSpreadsheet();

      // Earlier versions of this PR cached raw flags as booleans, not numbers.
      const cache = await sqlite.openDatabase(
        db.getDatabasePath().replace(/db.sqlite$/, 'cache.sqlite'),
      );
      sqlite.runQuery(
        cache,
        "UPDATE kvcache SET value = 'false' WHERE key = ?",
        ['budget202601!carryover-stored-' + food.id],
      );
      sqlite.runQuery(
        cache,
        "DELETE FROM kvcache WHERE key LIKE '%!carryover-chain-%'",
      );
      sqlite.closeDatabase(cache);

      await sheet.loadSpreadsheet(db);
      await budget.createAllBudgets();
      const january = await handlers['envelope-budget-month']({
        month: '2026-01',
      });
      expect(january).toContainEqual({
        name: 'budget202601!carryover-' + food.id,
        value: false,
      });
      const february = await handlers['api/budget-month']({ month: '2026-02' });
      expect(february).toMatchObject({
        lastMonthOverspent: -2000,
        toBudget: 7000,
      });
      expect(
        february.categoryGroups
          .flatMap(g => g.categories)
          .find(c => c.id === food.id).balance,
      ).toBe(0);
    } finally {
      vi.unstubAllEnvs();
      global.resetTime();
    }
  }, 20_000);

  // Slow: each starts from the bundled database and brings it up to date.
  // Kept last here: the tests above run close to their time limit, and take
  // longer the more budgets have been loaded before them
  describe('a new budget', { timeout: 30_000 }, () => {
    const documentDir = fs.join(__dirname, '/../mocks/files/budgets');
    let createdBudgetId: string | undefined;

    beforeEach(() => {
      fs._setDocumentDir(documentDir);
      createdBudgetId = undefined;
    });

    afterEach(async () => {
      await runHandler(handlers['close-budget']);
      if (createdBudgetId) {
        await fs.removeDirRecursively(fs.join(documentDir, createdBudgetId));
      }
      // As a budget loaded in a test leaves it, for the tests that follow
      setSyncingMode('disabled');
    });

    async function countRecordedChanges() {
      const { count } = await db.first<{ count: number }>(
        'SELECT COUNT(*) AS count FROM messages_crdt',
      );
      return count;
    }

    async function readMetadata(id: string) {
      return JSON.parse(
        await fs.readFile(fs.join(documentDir, id, 'metadata.json')),
      );
    }

    test('starts with the preferences it is given', async () => {
      const { id, error } = await runHandler(handlers['create-budget'], {
        budgetName: '  Household  ',
        syncedPrefs: {
          budgetType: 'tracking',
          numberFormat: 'dot-comma',
          hideFraction: 'true',
          dateFormat: 'dd/MM/yyyy',
          firstDayOfWeekIdx: '1',
        },
      });
      createdBudgetId = id;

      expect(error).toBe(undefined);
      expect(prefs.getPrefs().budgetName).toBe('Household');
      expect(await runHandler(handlers['preferences/get'])).toMatchObject({
        budgetType: 'tracking',
        numberFormat: 'dot-comma',
        hideFraction: 'true',
        dateFormat: 'dd/MM/yyyy',
        firstDayOfWeekIdx: '1',
      });
      // The spreadsheet, loaded as the default type, has followed
      expect(sheet.get().meta().budgetType).toBe('tracking');
    });

    test('keeps the default type when given one that does not exist', async () => {
      const { id, error } = await runHandler(handlers['create-budget'], {
        budgetName: 'Household',
        syncedPrefs: { budgetType: 'nonsense', dateFormat: 'dd/MM/yyyy' },
      });
      createdBudgetId = id;

      expect(error).toBe(undefined);
      const syncedPrefs = await runHandler(handlers['preferences/get']);
      expect(syncedPrefs.budgetType).not.toBe('nonsense');
      expect(syncedPrefs.dateFormat).toBe('dd/MM/yyyy');
      expect(sheet.get().meta().budgetType).toBe('envelope');
    });

    test('is uploaded unless it is to stay on the device', async () => {
      const uploadSpy = vi
        .spyOn(cloudStorage, 'upload')
        .mockResolvedValue(undefined);
      try {
        const { id } = await runHandler(handlers['create-budget'], {
          budgetName: 'Household',
        });
        createdBudgetId = id;

        expect(uploadSpy).toHaveBeenCalledTimes(1);
        expect((await readMetadata(id)).isLocalOnly).toBe(undefined);
      } finally {
        uploadSpy.mockRestore();
      }
    });

    test('stays on the device when asked to', async () => {
      const uploadSpy = vi
        .spyOn(cloudStorage, 'upload')
        .mockResolvedValue(undefined);
      try {
        const { id, cloudFileId } = await runHandler(
          handlers['create-budget'],
          { budgetName: 'Household', isLocalOnly: true },
        );
        createdBudgetId = id;

        expect(uploadSpy).not.toHaveBeenCalled();
        expect(cloudFileId).toBe(undefined);
        expect((await readMetadata(id)).isLocalOnly).toBe(true);
      } finally {
        uploadSpy.mockRestore();
      }
    });

    test('records what changes while it is first uploaded, and turns syncing on only after', async () => {
      const { id } = await runHandler(handlers['create-budget'], {
        budgetName: 'Household',
        isLocalOnly: true,
      });
      createdBudgetId = id;
      const changesBeforeUpload = await countRecordedChanges();

      let wasSyncHeldBackDuringUpload = false;
      const uploadSpy = vi
        .spyOn(cloudStorage, 'upload')
        .mockImplementation(async () => {
          wasSyncHeldBackDuringUpload = checkSyncingMode('offline');
          // The uploaded file was read before this, so it lacks it
          await runMutator(() =>
            db.insertCategoryGroup({ name: 'Added during the upload' }),
          );
        });
      try {
        const result = await runHandler(handlers['start-syncing-budget']);

        expect(result).toEqual({});
        // The one upload that a budget kept on the device is let through for
        expect(uploadSpy).toHaveBeenCalledTimes(1);
        expect(uploadSpy).toHaveBeenCalledWith({ isStartingToSync: true });
        expect(wasSyncHeldBackDuringUpload).toBe(true);
        // Kept for the first sync to send
        expect(await countRecordedChanges()).toBeGreaterThan(
          changesBeforeUpload,
        );
        expect(checkSyncingMode('enabled')).toBe(true);
        expect(checkSyncingMode('offline')).toBe(false);
        expect(prefs.getPrefs().isLocalOnly).toBe(false);
      } finally {
        uploadSpy.mockRestore();
      }
    });

    test('stays a budget of this device when its first upload fails', async () => {
      const { id } = await runHandler(handlers['create-budget'], {
        budgetName: 'Household',
        isLocalOnly: true,
      });
      createdBudgetId = id;

      const uploadSpy = vi
        .spyOn(cloudStorage, 'upload')
        .mockRejectedValue(FileUploadError('network'));
      const logSpy = vi.spyOn(logger, 'log').mockImplementation(() => null);
      try {
        const result = await runHandler(handlers['start-syncing-budget']);

        expect(result).toEqual({
          error: expect.objectContaining({ reason: 'network' }),
        });
        // Not left recording for a sync that is not coming
        expect(checkSyncingMode('disabled')).toBe(true);
        expect(prefs.getPrefs().isLocalOnly).toBe(true);
      } finally {
        uploadSpy.mockRestore();
        logSpy.mockRestore();
      }
    });

    test('is not uploaded by the way, nor copied with its choice to stay', async () => {
      const { id } = await runHandler(handlers['create-budget'], {
        budgetName: 'Household',
        isLocalOnly: true,
      });
      createdBudgetId = id;

      // As loading a backup or importing a file would
      await expect(cloudStorage.upload()).rejects.toMatchObject({
        type: 'FileUploadError',
        reason: 'local-only',
      });

      // An export of it is a budget like any other. Exporting writes the
      // database out by way of a file in the data folder, and removes it.
      // It also dates its files, which the clock of these tests is too
      // early for
      process.env.ACTUAL_DATA_DIR = documentDir;
      global.restoreDateNow();
      try {
        const exported = await cloudStorage.exportBuffer();
        const entries = safeUnzip(exported.data);
        const metadata = JSON.parse(
          Buffer.from(entries['metadata.json']).toString('utf8'),
        );
        expect(metadata.budgetName).toBe('Household');
        expect('isLocalOnly' in metadata).toBe(false);
      } finally {
        global.restoreFakeDateNow();
        delete process.env.ACTUAL_DATA_DIR;
      }
      // The budget itself stays as it was
      expect((await readMetadata(id)).isLocalOnly).toBe(true);
    });

    test('is copied to be synced when the copy is asked to be', async () => {
      const { id } = await runHandler(handlers['create-budget'], {
        budgetName: 'Household',
        isLocalOnly: true,
      });
      createdBudgetId = id;
      await runHandler(handlers['close-budget']);

      let wasKeptOnDeviceDuringUpload = true;
      const uploadSpy = vi
        .spyOn(cloudStorage, 'upload')
        .mockImplementation(async () => {
          wasKeptOnDeviceDuringUpload = cloudStorage.isKeptOnDevice();
        });
      try {
        const syncedCopyId = await runHandler(handlers['duplicate-budget'], {
          id,
          newName: 'Copy to sync',
          cloudSync: true,
          open: 'none',
        });

        // The choice to stay was made for the original, not for this copy:
        // its upload is not one that is refused
        expect(uploadSpy).toHaveBeenCalledTimes(1);
        expect(wasKeptOnDeviceDuringUpload).toBe(false);
        expect((await readMetadata(syncedCopyId)).isLocalOnly).toBe(undefined);

        const deviceCopyId = await runHandler(handlers['duplicate-budget'], {
          id,
          newName: 'Copy to keep',
          cloudSync: false,
          open: 'none',
        });

        // Not asked to be synced, it stays as its original was
        expect(uploadSpy).toHaveBeenCalledTimes(1);
        expect((await readMetadata(deviceCopyId)).isLocalOnly).toBe(true);
      } finally {
        uploadSpy.mockRestore();
        for (const name of await fs.listDir(documentDir)) {
          if (name.startsWith('Copy-to-')) {
            await fs.removeDirRecursively(fs.join(documentDir, name));
          }
        }
      }
    });

    test('is not kept when it has to reach the server and does not', async () => {
      const uploadSpy = vi
        .spyOn(cloudStorage, 'upload')
        .mockRejectedValue(FileUploadError('network'));
      try {
        const result = await runHandler(handlers['create-budget'], {
          budgetName: 'Encrypted household',
          isUploadRequired: true,
        });

        expect(uploadSpy).toHaveBeenCalledTimes(1);
        expect(result).toEqual({ error: 'upload-failed' });
        // Closed, and gone from the device: its name is free again
        expect(prefs.getPrefs()).toEqual({});
        const budgets = await runHandler(handlers['get-budgets']);
        expect(
          budgets.some(budget => budget.name === 'Encrypted household'),
        ).toBe(false);
      } finally {
        uploadSpy.mockRestore();
        // Whatever a failing run would leave behind
        for (const name of await fs.listDir(documentDir)) {
          if (name.startsWith('Encrypted-household-')) {
            await fs.removeDirRecursively(fs.join(documentDir, name));
          }
        }
      }
    });

    test('says so when it could not be removed after failing to reach the server', async () => {
      const uploadSpy = vi
        .spyOn(cloudStorage, 'upload')
        .mockRejectedValue(FileUploadError('network'));
      const removalSpy = vi
        .spyOn(fs, 'removeDirRecursively')
        .mockRejectedValueOnce(new Error('The folder is in use'));
      try {
        const result = await runHandler(handlers['create-budget'], {
          budgetName: 'Encrypted household',
          isUploadRequired: true,
        });

        // Still listed, under its name: the caller has to know
        expect(result).toEqual({ error: 'upload-failed-budget-left' });
        const budgets = await runHandler(handlers['get-budgets']);
        expect(
          budgets.some(budget => budget.name === 'Encrypted household'),
        ).toBe(true);
      } finally {
        uploadSpy.mockRestore();
        removalSpy.mockRestore();
        for (const name of await fs.listDir(documentDir)) {
          if (name.startsWith('Encrypted-household-')) {
            await fs.removeDirRecursively(fs.join(documentDir, name));
          }
        }
      }
    });

    test('is kept on the device when an upload it can do without fails', async () => {
      const uploadSpy = vi
        .spyOn(cloudStorage, 'upload')
        .mockRejectedValue(FileUploadError('network'));
      try {
        const { id, error, cloudFileId } = await runHandler(
          handlers['create-budget'],
          { budgetName: 'Household' },
        );
        createdBudgetId = id;

        expect(error).toBe(undefined);
        expect(cloudFileId).toBe(undefined);
        expect(prefs.getPrefs().budgetName).toBe('Household');
      } finally {
        uploadSpy.mockRestore();
      }
    });

    test('says what is wrong with a name that cannot be used', async () => {
      const { id } = await runHandler(handlers['create-budget'], {
        budgetName: 'Household',
        isLocalOnly: true,
      });
      createdBudgetId = id;

      expect(
        await runHandler(handlers['validate-budget-name'], {
          name: 'Household',
        }),
      ).toMatchObject({
        valid: false,
        reason: 'taken',
        suggestedName: 'Household 1',
      });
      expect(
        await runHandler(handlers['validate-budget-name'], { name: '  ' }),
      ).toMatchObject({ valid: false, reason: 'blank' });
      expect(
        await runHandler(handlers['validate-budget-name'], {
          name: 'Another household',
        }),
      ).toEqual({ valid: true });
    });
  });
});

describe('Accounts', () => {
  test('Transfers are properly updated', async () => {
    await runMutator(async () => {
      await db.insertAccount({ id: 'one', name: 'one' });
      await db.insertAccount({ id: 'two', name: 'two' });
      await db.insertAccount({ id: 'three', name: 'three' });
      await db.insertPayee({
        id: 'transfer-one',
        name: '',
        transfer_acct: 'one',
      });
      await db.insertPayee({
        id: 'transfer-two',
        name: '',
        transfer_acct: 'two',
      });
      await db.insertPayee({
        id: 'transfer-three',
        name: '',
        transfer_acct: 'three',
      });
    });

    const id = 'test-transfer';
    await runHandler(handlers['transaction-add'], {
      id,
      account: 'one',
      amount: 5000,
      payee: 'transfer-two',
      date: '2017-01-01',
    });
    const differ = expectSnapshotWithDiffer(
      await db.all<db.DbTransaction>('SELECT * FROM transactions'),
    );

    await runHandler(handlers['transaction-update'], {
      ...(await db.getTransaction(id)),
      payee: 'transfer-three',
      date: '2017-01-03',
    });
    differ.expectToMatchDiff(
      await db.all<db.DbTransaction>('SELECT * FROM transactions'),
    );

    const transaction = await db.getTransaction(id);
    await runHandler(handlers['transaction-delete'], transaction);
    differ.expectToMatchDiff(
      await db.all<db.DbTransaction>('SELECT * FROM transactions'),
    );
  });
});

describe('Budget', () => {
  test('new budgets should be created', async () => {
    const spreadsheet = await sheet.loadSpreadsheet(db);

    await runMutator(async () => {
      await db.insertCategoryGroup({
        id: 'incomeGroup',
        name: 'incomeGroup',
        is_income: 1,
      });
      await db.insertCategoryGroup({ id: 'group1', name: 'group1' });
      await db.insertCategory({ name: 'foo', cat_group: 'group1' });
      await db.insertCategory({ name: 'bar', cat_group: 'group1' });
    });

    let bounds = await runHandler(handlers['get-budget-bounds']);
    expect(bounds.start).toBe('2016-10');
    expect(bounds.end).toBe('2018-01');
    expect(spreadsheet.meta().createdMonths).toMatchSnapshot();

    // Add a transaction (which needs an account) earlier then the
    // current earliest budget to test if it creates the necessary
    // budgets for the earlier months
    db.runQuery("INSERT INTO accounts (id, name) VALUES ('one', 'boa')");
    await runHandler(handlers['transaction-add'], {
      id: uuidv4(),
      date: '2016-05-06',
      amount: 50,
      account: 'one',
    });

    // Fast-forward in time to a future month and make sure it creates
    // budgets for the months in the future
    global.currentMonth = '2017-02';

    bounds = await runHandler(handlers['get-budget-bounds']);
    expect(bounds.start).toBe('2016-02');
    expect(bounds.end).toBe('2018-02');
    expect(spreadsheet.meta().createdMonths).toMatchSnapshot();

    await new Promise(resolve => spreadsheet.onFinish(resolve));
  });

  test('budget updates when changing a category', async () => {
    const spreadsheet = await sheet.loadSpreadsheet(db);
    function captureChangedCells(func) {
      return new Promise<unknown[]>(resolve => {
        let changed = [];
        const remove = spreadsheet.addEventListener('change', ({ names }) => {
          changed = changed.concat(names);
        });
        func().then(() => {
          remove();
          spreadsheet.onFinish(() => {
            resolve(changed);
          });
        });
      });
    }

    // Force the system to start tracking these months so budgets are
    // automatically updated when adding/deleting categories
    db.runQuery('INSERT INTO created_budgets (month) VALUES (?)', ['2017-01']);
    db.runQuery('INSERT INTO created_budgets (month) VALUES (?)', ['2017-02']);
    db.runQuery('INSERT INTO created_budgets (month) VALUES (?)', ['2017-03']);
    db.runQuery('INSERT INTO created_budgets (month) VALUES (?)', ['2017-04']);

    let categories;
    await captureChangedCells(async () => {
      await runMutator(() =>
        db.insertCategoryGroup({ id: 'group1', name: 'group1' }),
      );
      categories = [
        await runHandler(handlers['category-create'], {
          name: 'foo',
          groupId: 'group1',
        }),
        await runHandler(handlers['category-create'], {
          name: 'bar',
          groupId: 'group1',
        }),
        await runHandler(handlers['category-create'], {
          name: 'baz',
          groupId: 'group1',
        }),
        await runHandler(handlers['category-create'], {
          name: 'biz',
          groupId: 'group1',
        }),
      ];
    });

    db.runQuery("INSERT INTO accounts (id, name) VALUES ('boa', 'boa')");
    const trans = {
      id: 'boa-transaction',
      date: '2017-02-06',
      amount: 5000,
      account: 'boa',
      category: categories[0],
    };
    // Test insertions
    let changed = await captureChangedCells(() =>
      runHandler(handlers['transaction-add'], trans),
    );
    expect(
      changed.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)),
    ).toMatchSnapshot();
    // Test updates
    changed = await captureChangedCells(async () => {
      await runHandler(handlers['transaction-update'], {
        ...(await db.getTransaction(trans.id)),
        amount: 7000,
      });
    });
    expect(
      changed.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)),
    ).toMatchSnapshot();
    // Test deletions
    changed = await captureChangedCells(async () => {
      await runHandler(handlers['transaction-delete'], { id: trans.id });
    });
    expect(
      changed.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)),
    ).toMatchSnapshot();
  });

  test('resetting the budget cache computes each cell at most once', async () => {
    const spreadsheet = await sheet.loadSpreadsheet(db);

    let catId;
    await runMutator(async () => {
      await db.insertCategoryGroup({
        id: 'incomeGroup',
        name: 'incomeGroup',
        is_income: 1,
      });
      await db.insertCategoryGroup({ id: 'group1', name: 'group1' });
      catId = await db.insertCategory({ name: 'foo', cat_group: 'group1' });
      await db.insertCategory({ name: 'bar', cat_group: 'group1' });
    });

    // Creates the budget months, which is what populates `createdMonths`
    await runHandler(handlers['get-budget-bounds']);

    db.runQuery("INSERT INTO accounts (id, name) VALUES ('one', 'boa')");
    await runHandler(handlers['transaction-add'], {
      id: uuidv4(),
      date: '2017-01-05',
      amount: -3400,
      account: 'one',
      category: catId,
    });
    await runHandler(handlers['budget/budget-amount'], {
      month: '2017-01',
      category: catId,
      amount: 5000,
    });

    await sheet.waitOnSpreadsheet();

    const sheetName = monthUtils.sheetForMonth('2017-01');
    const valuesOf = () =>
      new Map(
        [...spreadsheet.getNodes()].map(([name, node]) => [name, node.value]),
      );
    const before = valuesOf();
    expect(before.get(`${sheetName}!sum-amount-${catId}`)).toBe(-3400);

    let computed = [];
    const remove = spreadsheet.addEventListener('change', ({ names }) => {
      computed = computed.concat(names);
    });
    await runHandler(handlers['reset-budget-cache']);
    remove();

    // Resetting the cache recomputes values, it doesn't change them
    expect(valuesOf()).toEqual(before);

    // Spend totals are seeded from a single grouped query rather than each
    // running its own `SELECT SUM(amount)`
    expect(computed.filter(name => name.includes('!sum-amount-'))).toEqual([]);

    // Everything downstream of the budget inputs used to be computed twice:
    // once when `loadUserBudgets` closed its own transaction, and again for
    // `recomputeAll`
    const seen = new Set();
    const computedTwice = computed.filter(name => {
      const duplicate = seen.has(name);
      seen.add(name);
      return duplicate;
    });
    expect(computedTwice).toEqual([]);

    // Everything else really was recomputed
    expect(computed).toContain(`${sheetName}!to-budget`);
  });
});

describe('Categories', () => {
  test('can be deleted', async () => {
    await sheet.loadSpreadsheet(db);

    await runMutator(async () => {
      await db.insertCategoryGroup({ id: 'group1', name: 'group1' });
      await db.insertCategory({ id: 'foo', name: 'foo', cat_group: 'group1' });
      await db.insertCategory({ id: 'bar', name: 'bar', cat_group: 'group1' });
    });

    let categories = await db.getCategories();
    expect(categories.length).toBe(2);
    expect(categories.find(cat => cat.name === 'foo')).not.toBeNull();
    expect(categories.find(cat => cat.name === 'bar')).not.toBeNull();
    await runHandler(handlers['category-delete'], { id: 'foo' });

    categories = await db.getCategories();
    expect(categories.length).toBe(1);
    expect(categories.find(cat => cat.name === 'bar')).not.toBeNull();
  });

  test('requires a transfer when only a budgeted amount is left', async () => {
    await sheet.loadSpreadsheet(db);

    await runMutator(async () => {
      await db.insertCategoryGroup({ id: 'group1', name: 'group1' });
      await db.insertCategoryGroup({
        id: 'group2',
        name: 'group2',
        is_income: 1,
      });
      await db.insertCategory({ id: 'foo', name: 'foo', cat_group: 'group1' });
    });
    await budget.createAllBudgets();

    expect(
      await runHandler(handlers['must-category-transfer'], { id: 'foo' }),
    ).toBe(false);

    // No transaction uses the category, yet a budgeted amount still makes
    // the delete dialog ask for a transfer, so its message must mention
    // budgeted amounts too (#9365).
    await budgetActions.setBudget({
      category: 'foo',
      month: monthUtils.currentMonth(),
      amount: 1000,
    });
    expect(
      await runHandler(handlers['must-category-transfer'], { id: 'foo' }),
    ).toBe(true);
  });

  test('transfers properly when deleted', async () => {
    await sheet.loadSpreadsheet(db);

    const transId = await runMutator(async () => {
      await db.insertCategoryGroup({ id: 'group1', name: 'group1' });
      await db.insertCategoryGroup({ id: 'group1b', name: 'group1b' });
      await db.insertCategoryGroup({
        id: 'group2',
        name: 'group2',
        is_income: 1,
      });
      await db.insertCategory({ id: 'foo', name: 'foo', cat_group: 'group1' });
      await db.insertCategory({ id: 'bar', name: 'bar', cat_group: 'group1b' });
      await db.insertCategory({
        id: 'income1',
        name: 'income1',
        is_income: 1,
        cat_group: 'group2',
      });
      await db.insertCategory({
        id: 'income2',
        name: 'income2',
        is_income: 1,
        cat_group: 'group2',
      });

      return await db.insertTransaction({
        date: '2017-01-01',
        account: 'acct',
        amount: 4500,
        category: 'foo',
      });
    });

    await budget.createAllBudgets();

    // Set a budget value for the category `foo` of 1000
    const sheetName = monthUtils.sheetForMonth('2018-01');
    await budgetActions.setBudget({
      category: 'foo',
      month: '2018-01',
      amount: 1000,
    });
    expect(sheet.getCellValue(sheetName, 'group-budget-group1')).toBe(1000);
    expect(sheet.getCellValue(sheetName, 'group-budget-group1b')).toBe(0);

    // Make sure the transaction has a category of `foo`
    let trans = await db.getTransaction(transId);
    expect(trans.category).toBe('foo');

    await runHandler(handlers['category-delete'], {
      id: 'foo',
      transferId: 'bar',
    });

    // Make sure the transaction has been updated
    trans = await db.getTransaction(transId);
    expect(trans.category).toBe('bar');

    // Make sure the budget value was transferred
    expect(sheet.getCellValue(sheetName, 'group-budget-group1')).toBe(0);
    expect(sheet.getCellValue(sheetName, 'group-budget-group1b')).toBe(1000);

    // Transfering an income category to an expense just doesn't make
    // sense. Make sure this doesn't do anything.
    await expect(
      runHandler(handlers['category-delete'], {
        id: 'income1',
        transferId: 'bar',
      }),
    ).rejects.toThrow('Cannot transfer between income and expense categories.');

    let categories = await db.getCategories();
    expect(categories.find(cat => cat.id === 'income1')).toBeDefined();

    // Make sure you can delete income categories
    await runHandler(handlers['category-delete'], {
      id: 'income1',
      transferId: 'income2',
    });

    categories = await db.getCategories();
    expect(categories.find(cat => cat.id === 'income1')).not.toBeDefined();
  });

  test('do not count as overspent when deleted', async () => {
    await sheet.loadSpreadsheet(db);

    await runMutator(async () => {
      await db.insertCategoryGroup({ id: 'group1', name: 'group1' });
      await db.insertCategoryGroup({
        id: 'group2',
        name: 'income',
        is_income: 1,
      });
      await db.insertCategory({ id: 'foo', name: 'foo', cat_group: 'group1' });
      await db.insertCategory({ id: 'bar', name: 'bar', cat_group: 'group1' });
      await db.insertAccount({ id: 'acct', name: 'acct' });

      // A deposit straight into the category, like a refund
      await db.insertTransaction({
        date: '2017-01-01',
        account: 'acct',
        amount: 10000,
        category: 'foo',
      });
    });

    await budget.createAllBudgets();

    // Move 1000 from `foo` to `bar`, which leaves `foo` with a negative
    // budgeted amount
    await budgetActions.setBudget({
      category: 'foo',
      month: '2017-01',
      amount: -1000,
    });
    await budgetActions.setBudget({
      category: 'bar',
      month: '2017-01',
      amount: 1000,
    });
    await sheet.waitOnSpreadsheet();

    const nextSheetName = monthUtils.sheetForMonth('2017-02');
    expect(sheet.getCellValue(nextSheetName, 'last-month-overspent')).toBe(0);
    const toBudget = sheet.getCellValue(nextSheetName, 'to-budget');

    await runHandler(handlers['category-delete'], {
      id: 'foo',
      transferId: 'bar',
    });
    await sheet.waitOnSpreadsheet();

    // The deleted category should not leave any overspending behind
    expect(sheet.getCellValue(nextSheetName, 'last-month-overspent')).toBe(0);
    expect(sheet.getCellValue(nextSheetName, 'to-budget')).toBe(toBudget);
  });
});

describe('Budget shutdown', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    await prefs.loadPrefs();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fs._setDocumentDir(null);
    setSyncingMode('disabled');
  });

  function deferred() {
    let resolve: () => void;
    const promise = new Promise<void>(resolvePromise => {
      resolve = resolvePromise;
    });
    return { promise, resolve };
  }

  test('finishes sync and schedule persistence before unloading, without admitting new syncs', async () => {
    await prefs.savePrefs({ cloudFileId: 'file', groupId: 'group' });
    fs._setDocumentDir(__dirname);
    setSyncingMode('enabled');
    const syncGate = deferred();
    const syncStarted = deferred();
    const writeGate = deferred();
    const writeStarted = deferred();
    const sheetGate = deferred();
    const sheetStarted = deferred();
    const postBinary = post.postBinary;
    const postSpy = vi
      .spyOn(post, 'postBinary')
      .mockImplementationOnce(async (...args) => {
        syncStarted.resolve();
        await syncGate.promise;
        return postBinary(...args);
      });
    let savedPrefs;
    vi.spyOn(fs, 'writeFile').mockImplementation(async (_path, contents) => {
      const metadata = JSON.parse(contents as string);
      if (metadata.lastScheduleRun) {
        writeStarted.resolve();
        await writeGate.promise;
        savedPrefs = metadata;
      }
      return true;
    });
    await lib.send('app-focused');
    await syncStarted.promise;
    const closePromise = lib.send('close-budget');

    try {
      await vi.runAllTimersAsync();
      expect(db.getDatabase()).not.toBeNull();

      vi.stubEnv('NODE_ENV', 'production');
      syncGate.resolve();
      await writeStarted.promise;
      await vi.runAllTimersAsync();
      expect(db.getDatabase()).not.toBeNull();

      vi.spyOn(sheet, 'waitOnSpreadsheet').mockImplementationOnce(async () => {
        sheetStarted.resolve();
        await sheetGate.promise;
      });
      writeGate.resolve();
      await sheetStarted.promise;
      await lib.send('app-focused');
      void scheduleFullSync();
      await vi.runAllTimersAsync();
      expect(postSpy).toHaveBeenCalledTimes(1);

      sheetGate.resolve();
      await vi.runAllTimersAsync();
      await expect(closePromise).resolves.toBe('ok');
      expect(savedPrefs).toMatchObject({
        groupId: 'group',
        lastScheduleRun: monthUtils.currentDay(),
      });
      expect(db.getDatabase()).toBeNull();
    } finally {
      syncGate.resolve();
      writeGate.resolve();
      sheetGate.resolve();
      await vi.runAllTimersAsync();
      await closePromise;
    }
  });

  test('drains schedule work queued by a rejecting mutator during shutdown', async () => {
    const errorLog = vi.spyOn(logger, 'error');
    const gate = deferred();
    const rejectingPromise = runMutator(() =>
      batchMessages(async () => {
        await gate.promise;
        throw new SyncError('invalid-schema');
      }),
    );
    const closePromise = lib.send('close-budget');

    try {
      await vi.runAllTimersAsync();
      gate.resolve();
      await expect(rejectingPromise).rejects.toThrow('invalid-schema');
      await vi.runAllTimersAsync();
      await expect(closePromise).resolves.toBe('ok');
      expect(db.getDatabase()).toBeNull();
      await runMutator(async () => undefined);
      expect(errorLog).not.toHaveBeenCalledWith(
        'Failed to run schedule service after sync',
        expect.anything(),
      );
    } finally {
      gate.resolve();
      await vi.runAllTimersAsync();
      await Promise.allSettled([rejectingPromise, closePromise]);
    }
  });
});
