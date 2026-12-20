// @ts-strict-ignore
import * as CRDT from '@actual-app/crdt';

import { createTestBudget } from '#mocks/budget';
import { captureBreadcrumb, captureException } from '#platform/exceptions';
import * as asyncStorage from '#platform/server/asyncStorage';
import * as connection from '#platform/server/connection';
import * as fs from '#platform/server/fs';
import { logger } from '#platform/server/log';
import {
  BudgetInUseError,
  flushSqliteStorage,
  forgetUnreachableSqliteFiles,
  hasMigratedSqliteFiles,
  OpfsUnavailableError,
  StorageLostError,
  StorageMigrationError,
  StorageUnavailableError,
} from '#platform/server/sqlite';
import { recoverLocalEncoding } from '#server/amount-encoding/files';
import { createApp } from '#server/app';
import * as budget from '#server/budget/base';
import { syncBaseSlots } from '#server/budget/base-slots';
import { stopFxDayWatch } from '#server/budget/fx-valuation';
import { rebuildSlotResolution } from '#server/budget/pockets';
import * as cloudStorage from '#server/cloud-storage';
import * as db from '#server/db';
import * as mappings from '#server/db/mappings';
import { resetFormulaPreferencesCache } from '#server/formulas/bootstrap';
import { handleBudgetImport } from '#server/importers';
import type { ImportableBudgetType } from '#server/importers';
import { app as mainApp } from '#server/main-app';
import { mutator, notifyBudgetClosing, runMutator } from '#server/mutators';
import * as prefs from '#server/prefs';
import { getServer } from '#server/server-config';
import * as sheet from '#server/sheet';
import {
  clearFullSyncTimeout,
  initialFullSync,
  resumeFullSync,
  setSyncingMode,
  stopFullSync,
} from '#server/sync';
import { deriveCoupledCellsForLoad } from '#server/sync/coupled-cells';
import * as syncMigrations from '#server/sync/migrate';
import { replayPendingMessages } from '#server/sync/replay';
import * as rules from '#server/transactions/transaction-rules';
import { clearUndo } from '#server/undo';
import { updateVersion } from '#server/update';
import {
  idFromBudgetName,
  uniqueBudgetName,
  validateBudgetName,
} from '#server/util/budget-name';
import { initializeImportedAmountEncoding } from '#server/util/currency';
import * as Platform from '#shared/platform';
import type { Budget } from '#types/budget';
import type { SyncedPrefs } from '#types/prefs';

import {
  loadBackup as _loadBackup,
  makeBackup as _makeBackup,
  getAvailableBackups,
  startBackupService,
  stopBackupService,
} from './backups';

const DEMO_BUDGET_ID = '_demo-budget';
const TEST_BUDGET_ID = '_test-budget';

// The synced preferences a budget can be given as it is created. Any other
// is set from inside the budget
const INITIAL_SYNCED_PREFS = [
  'budgetType',
  'numberFormat',
  'hideFraction',
  'dateFormat',
  'firstDayOfWeekIdx',
] as const satisfies ReadonlyArray<keyof SyncedPrefs>;

export type InitialSyncedPrefs = Pick<
  SyncedPrefs,
  (typeof INITIAL_SYNCED_PREFS)[number]
>;

export type BudgetFileHandlers = {
  'validate-budget-name': typeof handleValidateBudgetName;
  'unique-budget-name': typeof handleUniqueBudgetName;
  'get-budgets': typeof getBudgets;
  'get-remote-files': typeof getRemoteFiles;
  'reset-budget-cache': typeof resetBudgetCache;
  'upload-budget': typeof uploadBudget;
  'start-syncing-budget': typeof startSyncingBudget;
  'download-budget': typeof downloadBudget;
  'sync-budget': typeof syncBudget;
  'load-budget': typeof loadBudget;
  'create-demo-budget': typeof createDemoBudget;
  'close-budget': typeof closeBudget;
  'delete-budget': typeof deleteBudget;
  'duplicate-budget': typeof duplicateBudget;
  'create-budget': typeof createBudget;
  'import-budget': typeof importBudget;
  'export-budget': typeof exportBudget;
  'upload-file-web': typeof uploadFileWeb;
  'backups-get': typeof getBackups;
  'backup-load': typeof loadBackup;
  'backup-make': typeof makeBackup;
  'get-last-opened-backup': typeof getLastOpenedBackup;
};

export const app = createApp<BudgetFileHandlers>();
app.method('validate-budget-name', handleValidateBudgetName);
app.method('unique-budget-name', handleUniqueBudgetName);
app.method('get-budgets', getBudgets);
app.method('get-remote-files', getRemoteFiles);
app.method('reset-budget-cache', mutator(resetBudgetCache));
app.method('upload-budget', uploadBudget);
app.method('start-syncing-budget', startSyncingBudget);
app.method('download-budget', downloadBudget);
app.method('sync-budget', syncBudget);
app.method('load-budget', loadBudget);
app.method('create-demo-budget', createDemoBudget);
app.method('close-budget', closeBudget);
app.method('delete-budget', deleteBudget);
app.method('duplicate-budget', duplicateBudget);
app.method('create-budget', createBudget);
app.method('import-budget', importBudget);
app.method('export-budget', exportBudget);
app.method('upload-file-web', uploadFileWeb);
app.method('backups-get', getBackups);
app.method('backup-load', loadBackup);
app.method('backup-make', makeBackup);
app.method('get-last-opened-backup', getLastOpenedBackup);

async function handleValidateBudgetName({ name }: { name: string }) {
  return validateBudgetName(name);
}

async function handleUniqueBudgetName({ name }: { name: string }) {
  return uniqueBudgetName(name);
}

async function getBudgets() {
  const paths = await fs.listDir(fs.getDocumentDir());
  const budgets: (Budget | null)[] = await Promise.all(
    paths.map(async name => {
      const prefsPath = fs.join(fs.getDocumentDir(), name, 'metadata.json');
      if (await fs.exists(prefsPath)) {
        let prefs;
        try {
          prefs = JSON.parse(await fs.readFile(prefsPath));
        } catch (e) {
          logger.log('Error parsing metadata:', e.stack);
          return null;
        }

        // We treat the directory name as the canonical id so that if
        // the user moves it around/renames/etc, nothing breaks. The
        // id is stored in prefs just for convenience (and the prefs
        // will always update to the latest given id)
        if (name !== DEMO_BUDGET_ID) {
          return {
            id: name,
            ...(prefs.cloudFileId ? { cloudFileId: prefs.cloudFileId } : {}),
            ...(prefs.encryptKeyId ? { encryptKeyId: prefs.encryptKeyId } : {}),
            ...(prefs.groupId ? { groupId: prefs.groupId } : {}),
            ...(prefs.owner ? { owner: prefs.owner } : {}),
            name: prefs.budgetName || '(no name)',
          } satisfies Budget;
        }
      }

      return null;
    }),
  );

  return budgets.filter(Boolean) as Budget[];
}

async function getRemoteFiles() {
  return cloudStorage.listRemoteFiles();
}

async function resetBudgetCache() {
  const spreadsheet = sheet.get();

  // Hold the cache dirty for the whole reset so an interrupted one doesn't
  // leave a half-written cache looking clean.
  spreadsheet.startCacheBarrier();

  try {
    sheet.clearCache();

    let seededCells: string[] = [];

    // One transaction around the whole reset. `loadUserBudgets` would
    // otherwise close its own, queueing a computation pass over everything
    // downstream of the budget inputs that `recomputeAll` then repeats.
    spreadsheet.startTransaction();
    try {
      await sheet.loadUserBudgets(db);
      // Base slots with retired or later-generation lanes (MC-10).
      syncBaseSlots();

      // Seeding the spend totals from a single grouped query keeps the
      // recompute from running a `SELECT SUM(amount)` per category per month.
      seededCells = await budget.reseedSumAmounts([
        ...spreadsheet.meta().createdMonths,
      ]);

      // Recomputing everything will update the cache
      spreadsheet.recomputeAll(new Set(seededCells));
    } finally {
      // A transaction left open would stop the spreadsheet from queueing any
      // further computations, and make every later `waitOnSpreadsheet` throw.
      spreadsheet.endTransaction();
    }

    // The seeded cells were loaded rather than computed, so they aren't part
    // of the computation queue that normally gets cached.
    spreadsheet.saveCachedCells(seededCells);

    await sheet.waitOnSpreadsheet();
  } finally {
    spreadsheet.endCacheBarrier();
  }
}

async function uploadBudget({ id }: { id?: Budget['id'] } = {}): Promise<{
  error?: { reason: string };
}> {
  if (id) {
    if (prefs.getPrefs()) {
      throw new Error('upload-budget: id given but prefs already loaded');
    }

    await prefs.loadPrefs(id);
  }

  try {
    await cloudStorage.upload();
  } catch (e) {
    logger.log(e);
    if (e.type === 'FileUploadError') {
      return { error: e };
    }
    captureException(e);
    return { error: { reason: 'internal' } };
  } finally {
    if (id) {
      prefs.unloadPrefs();
    }
  }

  return {};
}

// Puts the open budget, kept on this device until now, on the server and
// starts syncing it
async function startSyncingBudget(): Promise<{
  error?: { reason: string; meta?: unknown };
}> {
  // What changes while the upload runs is not in the file that is uploaded.
  // It is recorded from here on, and sent nowhere, for the first sync to send
  const previousMode = setSyncingMode('offline');
  try {
    await cloudStorage.upload({ isStartingToSync: true });
  } catch (e) {
    // Still a budget of this device only, to be tried again: its choice to
    // stay is lifted only once it has its place on the server
    setSyncingMode(previousMode);
    logger.log(e);
    if (e.type === 'FileUploadError') {
      return { error: e };
    }
    captureException(e);
    return { error: { reason: 'internal' } };
  }

  // On the server the budget syncs whatever it was chosen to do before.
  // The choice goes all the same, so as not to come back for a budget that
  // loses its place there. Where that cannot be written, it is gone until
  // the budget is opened again
  await prefs.savePrefs({ isLocalOnly: false }).catch(captureException);

  // Turns syncing on. A first sync that fails is tried again like any other
  await syncBudget();
  return {};
}

async function downloadBudget({
  cloudFileId,
  localId,
}: {
  cloudFileId: Budget['cloudFileId'];
  localId?: Budget['id'];
}): Promise<{ id?: Budget['id']; error?: { reason: string; meta?: unknown } }> {
  let result;
  try {
    if (localId) {
      await closeBudget();
    }
    result = await cloudStorage.download(cloudFileId, localId);
  } catch (e) {
    if (e.type === 'FileDownloadError') {
      if (e.reason === 'file-exists' && e.meta.id) {
        await prefs.loadPrefs(e.meta.id);
        const name = prefs.getPrefs().budgetName;
        prefs.unloadPrefs();

        e.meta = { ...e.meta, name };
      }

      return { error: e };
    } else {
      captureException(e);
      return { error: { reason: 'internal' } };
    }
  }

  const id = result.id;
  await closeBudget();
  await loadBudget({ id });
  result = await syncBudget();

  if (result.error) {
    return result;
  }
  return { id };
}

// open and sync, but don't close
async function syncBudget() {
  setSyncingMode('enabled');
  const result = await initialFullSync();

  return result;
}

// The load in progress: a second request for the same budget waits for it.
// Prefs are set before the database opens, so the shortcut in
// `loadBudgetOnce` would otherwise answer a tab that joins through the
// coordinator while the storage is still moving the budget over
let loading: {
  id: Budget['id'];
  result: ReturnType<typeof loadBudgetOnce>;
} | null = null;

async function loadBudget({ id }: { id: Budget['id'] }) {
  if (loading?.id === id) {
    return loading.result;
  }
  const result = loadBudgetOnce(id).finally(() => {
    if (loading?.result === result) {
      loading = null;
    }
  });
  loading = { id, result };
  return result;
}

async function loadBudgetOnce(id: Budget['id']) {
  const currentPrefs = prefs.getPrefs();

  if (currentPrefs) {
    if (currentPrefs.id === id) {
      // If it's already loaded, do nothing
      return {};
    } else {
      // Otherwise, close the currently loaded budget
      await closeBudget();
    }
  }

  return _loadBudget(id);
}

async function createDemoBudget() {
  // Make sure the read only flag isn't leftover (normally it's
  // reset when signing in, but you don't have to sign in for the
  // demo budget)
  await asyncStorage.setItem('readOnly', '');

  return createBudget({
    budgetName: 'Demo Budget',
    testMode: true,
    testBudgetId: DEMO_BUDGET_ID,
  });
}

async function closeBudget() {
  // Cancels exchange-rate work first, so closing does not wait on it.
  notifyBudgetClosing();
  await stopFullSync();
  try {
    return await unloadBudget();
  } finally {
    resumeFullSync();
  }
}

async function unloadBudget() {
  captureBreadcrumb({ message: 'Closing budget' });
  resetFormulaPreferencesCache();

  stopFxDayWatch();
  // The spreadsheet may be running, wait for it to complete
  await sheet.waitOnSpreadsheet();
  sheet.unloadSpreadsheet();

  clearFullSyncTimeout();
  await mainApp.stopServices();

  db.closeDatabase();
  // The IndexedDB fallback writes lazily: the budget is closed only once
  // its last write is in
  try {
    await flushSqliteStorage();
  } catch (error) {
    captureException(error);
  }

  try {
    await asyncStorage.setItem('lastBudget', '');
  } catch {
    // This might fail if we are shutting down after failing to load a
    // budget. We want to unload whatever has already been loaded but
    // be resilient to anything failing
  }

  prefs.unloadPrefs();
  stopBackupService();
  return 'ok';
}

async function deleteBudget({
  id,
  cloudFileId,
  shouldAbandonUnreachable = false,
}: {
  id?: Budget['id'];
  cloudFileId?: Budget['cloudFileId'];
  // Go ahead although the browser keeps the local copy out of reach: it
  // leaves this device's list, and its data stays where it cannot be seen
  shouldAbandonUnreachable?: boolean;
}): Promise<'ok' | 'fail' | 'opfs-unavailable'> {
  // The local copy is looked at before anything goes. Where the browser
  // keeps it out of reach nothing is deleted, on the server either, until
  // the caller has agreed to give that copy up
  let openError: unknown = null;
  if (id) {
    // opening and then closing the database is a hack to be able to delete
    // the budget file if it hasn't been opened yet.  This needs a better
    // way, but works for now.
    try {
      await db.openDatabase(id);
      db.closeDatabase();
    } catch (error) {
      openError = error;
    }
  }
  const isUnreachable = openError instanceof OpfsUnavailableError;
  if (isUnreachable && !shouldAbandonUnreachable) {
    return 'opfs-unavailable';
  }
  // A copy the browser lost cannot be opened either, and has nothing left
  // to lose: its records go like any other's
  const isLost = openError instanceof StorageLostError;

  // If it's a cloud file, you can delete it from the server by
  // passing its cloud id
  if (cloudFileId) {
    await cloudStorage.removeFile(cloudFileId).catch(() => {
      // Ignore errors
    });
  }

  // If a local file exists, you can delete it by passing its local id
  if (id) {
    if (openError != null && !isUnreachable && !isLost) {
      return 'fail';
    }
    try {
      const budgetDir = fs.getBudgetDir(id);
      if (isUnreachable) {
        await forgetUnreachableSqliteFiles([fs.join(budgetDir, 'db.sqlite')]);
      }
      await fs.removeDirRecursively(budgetDir);
    } catch {
      return 'fail';
    }
  }

  return 'ok';
}

async function duplicateBudget({
  id,
  newName,
  cloudSync,
  open,
}: {
  id: Budget['id'];
  newName: Budget['name'];
  cloudSync: boolean;
  open: 'none' | 'original' | 'copy';
}): Promise<Budget['id']> {
  const { valid, message } = await validateBudgetName(newName);
  if (!valid) throw new Error(message);

  const budgetDir = fs.getBudgetDir(id);

  const newId = await idFromBudgetName(newName);

  // copy metadata from current budget
  // replace id with new budget id and budgetName with new budget name
  const metadataText = await fs.readFile(fs.join(budgetDir, 'metadata.json'));
  const metadata = JSON.parse(metadataText);
  metadata.id = newId;
  metadata.budgetName = newName;
  [
    'cloudFileId',
    'groupId',
    'lastUploaded',
    'encryptKeyId',
    'lastSyncedTimestamp',
  ].forEach(item => {
    if (metadata[item]) delete metadata[item];
  });
  // A copy that is asked to be synced is not kept on this device, whatever
  // was chosen for the budget it is made from. One that is not asked to be
  // stays as its original was
  if (cloudSync) {
    delete metadata.isLocalOnly;
  }

  try {
    const newBudgetDir = fs.getBudgetDir(newId);
    await fs.mkdir(newBudgetDir);

    // write metadata for new budget
    await fs.writeFile(
      fs.join(newBudgetDir, 'metadata.json'),
      JSON.stringify(metadata),
    );

    await fs.copyFile(
      fs.join(budgetDir, 'db.sqlite'),
      fs.join(newBudgetDir, 'db.sqlite'),
    );
  } catch (error) {
    // Clean up any partially created files
    try {
      const newBudgetDir = fs.getBudgetDir(newId);
      if (await fs.exists(newBudgetDir)) {
        await fs.removeDirRecursively(newBudgetDir);
      }
    } catch {} // Ignore cleanup errors
    // Passed on as it is, for the client to explain: the copy only wraps it
    const unreachable = [error, error.cause].find(
      candidate => candidate instanceof OpfsUnavailableError,
    );
    if (unreachable) {
      throw unreachable;
    }
    throw new Error(`Failed to duplicate budget file: ${error.message}`);
  }

  // load in and validate
  const { error } = await _loadBudget(newId);
  if (error) {
    logger.log('Error duplicating budget: ' + error);
    return error;
  }

  if (cloudSync) {
    try {
      await cloudStorage.upload();
    } catch (error) {
      logger.warn('Failed to sync duplicated budget to cloud:', error);
      // Ignore any errors uploading. If they are offline they should
      // still be able to create files.
    }
  }

  await closeBudget();
  if (open === 'original') await _loadBudget(id);
  if (open === 'copy') await _loadBudget(newId);

  return newId;
}

async function applyInitialSyncedPrefs(syncedPrefs: InitialSyncedPrefs = {}) {
  const entries = INITIAL_SYNCED_PREFS.flatMap(id => {
    const value = syncedPrefs[id];
    if (typeof value !== 'string' || value === '') {
      return [];
    }
    if (
      id === 'budgetType' &&
      !prefs.BUDGET_TYPES.some(budgetType => budgetType === value)
    ) {
      return [];
    }
    return [{ id, value }];
  });

  if (entries.length === 0) {
    return;
  }

  // Written the way an import writes: they are part of the new file, with
  // nothing queued for a server the file has not reached yet
  const previousMode = setSyncingMode('import');
  try {
    await runMutator(async () => {
      for (const entry of entries) {
        await db.update('preferences', entry);
      }
    });
  } finally {
    setSyncingMode(previousMode);
  }

  resetFormulaPreferencesCache();

  // The spreadsheet was loaded as the default type
  const budgetType = entries.find(entry => entry.id === 'budgetType')?.value;
  if (budgetType) {
    await budget.setType(budgetType);
  }
}

async function createBudget({
  budgetName,
  avoidUpload,
  testMode,
  testBudgetId,
  syncedPrefs,
  isLocalOnly,
  isUploadRequired,
}: {
  budgetName?: Budget['name'];
  avoidUpload?: boolean;
  testMode?: boolean;
  testBudgetId?: Budget['name'];
  /** Preferences the budget starts with, in place of the defaults. */
  syncedPrefs?: InitialSyncedPrefs;
  /** Keep the budget on this device: it is not uploaded, nor synced later. */
  isLocalOnly?: boolean;
  /**
   * The budget is wanted only if it reaches the server, as one is that is
   * to be encrypted there. Where its upload fails it is not kept.
   */
  isUploadRequired?: boolean;
} = {}): Promise<{
  error?:
    | Awaited<ReturnType<typeof _loadBudget>>['error']
    // The budget had to reach the server, did not, and is gone again
    | 'upload-failed'
    // The same, with what was made of the budget still on this device
    | 'upload-failed-budget-left';
  id?: Budget['id'];
  // Set when the budget reached the server
  cloudFileId?: Budget['cloudFileId'];
}> {
  budgetName = budgetName?.trim();

  let id;
  if (testMode) {
    budgetName = budgetName || 'Test Budget';
    id = testBudgetId || TEST_BUDGET_ID;

    if (await fs.exists(fs.getBudgetDir(id))) {
      // Close the budget first if it's currently loaded, so the
      // database is properly shut down before we remove its files.
      if (prefs.getPrefs()?.id === id) {
        await closeBudget();
      }
      await fs.removeDirRecursively(fs.getBudgetDir(id));
    }
  } else {
    // Generate budget name if not given
    if (!budgetName) {
      budgetName = await uniqueBudgetName();
    }

    id = await idFromBudgetName(budgetName);
  }

  const budgetDir = fs.getBudgetDir(id);
  await fs.mkdir(budgetDir);

  // Create the initial database
  await fs.copyFile(fs.bundledDatabasePath, fs.join(budgetDir, 'db.sqlite'));

  // Create the initial prefs file
  await fs.writeFile(
    fs.join(budgetDir, 'metadata.json'),
    JSON.stringify({
      ...prefs.getDefaultPrefs(id, budgetName),
      ...(isLocalOnly ? { isLocalOnly: true } : {}),
    }),
  );

  // Load it in
  const { error } = await _loadBudget(id);
  if (error) {
    logger.log('Error creating budget: ' + error);
    return { error };
  }

  // Before the upload, so that the file reaches the server with them
  await applyInitialSyncedPrefs(syncedPrefs);
  await initializeImportedAmountEncoding('');

  if (!avoidUpload && !testMode && !isLocalOnly) {
    try {
      await cloudStorage.upload();
    } catch {
      // Ignore any errors uploading. If they are offline they should
      // still be able to create files.
    }

    if (isUploadRequired && !prefs.getPrefs()?.cloudFileId) {
      // Kept on this device, it would be offered for upload later as it
      // is by then: with all that was entered since, and unencrypted. It
      // is taken back instead, for the caller to ask again
      await closeBudget();
      try {
        await fs.removeDirRecursively(budgetDir);
      } catch (e) {
        // What is left of it is on this device only, and listed there.
        // The caller is told, for it holds on to the name of the budget
        captureException(e);
        return { error: 'upload-failed-budget-left' };
      }
      return { error: 'upload-failed' };
    }
  }

  if (testMode) {
    await createTestBudget(mainApp.handlers);
  }

  return { id, cloudFileId: prefs.getPrefs()?.cloudFileId };
}

async function importBudget({
  filepath,
  buffer,
  filename,
  type,
}: {
  type: ImportableBudgetType;
  /** Path to the file to import, on the engine's filesystem. */
  filepath?: string;
  /** Raw contents of the file to import; alternative to `filepath`. */
  buffer?: ArrayBuffer;
  /**
   * Original name of the imported file; only used together with `buffer`,
   * to derive the budget name for some import types.
   */
  filename?: string;
}): Promise<{ error?: string; meta?: unknown; id?: string }> {
  try {
    let contents: Buffer;
    let name: string;
    if (filepath != null) {
      if (!(await fs.exists(filepath))) {
        throw new Error(`File not found at the provided path: ${filepath}`);
      }

      contents = Buffer.from(await fs.readFile(filepath, 'binary'));
      name = filepath;
    } else if (buffer != null) {
      contents = Buffer.from(buffer);
      name = filename || 'budget-import';
    } else {
      throw new Error('Either `filepath` or `buffer` must be given');
    }

    const results = await handleBudgetImport(type, name, contents);
    if (results && results.error) {
      return results;
    }
    // A successful import leaves the imported budget loaded
    return { id: prefs.getPrefs()?.id };
  } catch (err) {
    err.message = 'Error importing budget: ' + err.message;
    captureException(err);
    return { error: 'internal-error' };
  }
}

async function exportBudget() {
  try {
    const exported = await cloudStorage.exportBuffer();
    return {
      data: exported?.data ?? null,
      warnings: exported?.warnings ?? [],
    };
  } catch (err) {
    err.message = 'Error exporting budget: ' + err.message;
    captureException(err);
    return { error: 'internal-error' };
  }
}

function onSheetChange({ names }: { names: string[] }) {
  const nodes = names.map(name => {
    const node = sheet.get()._getNode(name);
    return { name: node.name, value: node.value };
  });
  connection.send('cells-changed', nodes);
}

async function _loadBudget(id: Budget['id']): Promise<{
  error?:
    | 'budget-not-found'
    | 'loading-budget'
    | 'out-of-sync-migrations'
    | 'out-of-sync-data'
    | 'opening-budget'
    | 'budget-in-use'
    | 'storage-migration-failed'
    | 'storage-unavailable'
    | 'opfs-unavailable'
    | 'storage-lost';
  // What the user calls the budget, where it got as far as its
  // preferences, for the client to say which one this is about
  budgetName?: string;
  // With `storage-migration-failed`: whether the budget could be opened
  // on the previous storage engine instead, or null where that could not
  // be found out
  canKeepPreviousStorage?: boolean | null;
}> {
  let dir: string;
  try {
    dir = fs.getBudgetDir(id);
  } catch (e) {
    captureException(
      new Error('`getBudgetDir` failed in `loadBudget`: ' + e.message),
    );
    return { error: 'budget-not-found' };
  }

  captureBreadcrumb({ message: 'Loading budget ' + dir });

  if (!(await fs.exists(dir))) {
    captureException(new Error('budget directory does not exist'));
    return { error: 'budget-not-found' };
  }

  // Kept from this load's own preferences: the ones in memory are
  // whichever budget's were loaded last
  let budgetName: string | undefined;
  try {
    resetFormulaPreferencesCache();
    ({ budgetName } = await prefs.loadPrefs(id));
    await db.openDatabase(id);
  } catch (e) {
    captureBreadcrumb({ message: 'Error loading budget ' + id });
    await closeBudget();
    // Expected conditions on the web storage, not bugs
    if (e instanceof BudgetInUseError) {
      return { error: 'budget-in-use', budgetName };
    }
    if (e instanceof StorageMigrationError) {
      logger.error('Storage migration failed', e);
      return {
        error: 'storage-migration-failed',
        budgetName,
        // Offered while no other budget lives in the new storage: going
        // back moves every budget there back first, which with others
        // moved is left to the setting. This budget's own row does not
        // count; it has one when it was being taken over from the
        // fallback store, and goes back like any other. A lookup that
        // fails says neither
        canKeepPreviousStorage: await hasMigratedSqliteFiles(
          undefined,
          fs.join(dir, 'db.sqlite'),
        ).then(
          hasOthers => !hasOthers,
          () => null,
        ),
      };
    }
    if (e instanceof StorageUnavailableError) {
      logger.error('Storage unavailable', e);
      return {
        error:
          e instanceof OpfsUnavailableError
            ? 'opfs-unavailable'
            : 'storage-unavailable',
        budgetName,
      };
    }
    if (e instanceof StorageLostError) {
      logger.error('Storage lost', e);
      return { error: 'storage-lost', budgetName };
    }
    captureException(e);
    return { error: 'opening-budget', budgetName };
  }

  // Older versions didn't tag the file with the current user, so do
  // so now
  if (!prefs.getPrefs().userId) {
    const userId = await asyncStorage.getItem('user-token');
    await prefs.savePrefs({ userId });
  }

  try {
    await updateVersion();
    // The preferences table exists after schema migration. Its encoding and
    // recovery state commit atomically with the amounts in SQLite.
    const database = db.getDatabase();
    if (!database) throw new Error('amount-encoding-budget-not-open');
    await prefs.savePrefs(recoverLocalEncoding(database), { avoidSync: true });
  } catch (e) {
    logger.warn('Error updating', e);
    let result;
    if (e.message.includes('out-of-sync-migrations')) {
      result = { error: 'out-of-sync-migrations' };
    } else if (e.message.includes('out-of-sync-data')) {
      result = { error: 'out-of-sync-data' };
    } else {
      captureException(e);
      logger.info('Error updating budget ' + id, e);
      logger.log('Error updating budget', e);
      result = { error: 'loading-budget', budgetName };
    }

    await closeBudget();
    return result;
  }

  try {
    // Apply sync messages deferred from a newer app version, now that
    // migrations have run. Skipped without a sync server: serverless
    // edits aren't in the crdt log, so replay couldn't tell whether a
    // pending value is stale.
    if (getServer()) {
      replayPendingMessages();
    }
  } catch (e) {
    // Failing to replay shouldn't block loading the budget; the
    // messages stay pending
    captureException(e);
  }
  // Rows written by an older client or a crash mid-load are made coherent
  // before the spreadsheet reads them.
  deriveCoupledCellsForLoad();
  // Lanes resolved differently than the cached spend totals assumed.
  if (rebuildSlotResolution().size > 0) {
    db.runQuery('DELETE FROM kvcache_key');
  }

  await db.loadClock();

  if (prefs.getPrefs().resetClock) {
    // If we need to generate a fresh clock, we need to generate a new
    // client id. This happens when the database is transferred to a
    // new device.
    //
    // TODO: The client id should be stored elsewhere. It shouldn't
    // work this way, but it's fine for now.
    CRDT.getClock().timestamp.setNode(CRDT.makeClientId());
    db.runQuery(
      'INSERT OR REPLACE INTO messages_clock (id, clock) VALUES (1, ?)',
      [CRDT.serializeClock(CRDT.getClock())],
    );

    await prefs.savePrefs({ resetClock: false });
  }

  if (!Platform.isBrowser && process.env.NODE_ENV !== 'test') {
    startBackupService(id);
  }

  try {
    await sheet.loadSpreadsheet(db, onSheetChange);
  } catch (e) {
    captureException(e);
    await closeBudget();
    return { error: 'opening-budget' };
  }

  // This is a bit leaky, but we need to set the initial budget type
  const { value: budgetType = 'envelope' } =
    (await db.first<Pick<db.DbPreference, 'value'>>(
      'SELECT value from preferences WHERE id = ?',
      ['budgetType'],
    )) ?? {};
  sheet.get().meta().budgetType = budgetType as prefs.BudgetType;
  await budget.createAllBudgets();

  // Load all the in-memory state
  await mappings.loadMappings();
  await rules.loadRules();
  syncMigrations.listen();
  mainApp.startServices();

  clearUndo();

  // Ensure that syncing is enabled
  if (process.env.NODE_ENV !== 'test') {
    if (id === DEMO_BUDGET_ID) {
      setSyncingMode('disabled');
    } else {
      // A budget chosen to stay on this device is left off the server
      // until it is uploaded, which gives it its `cloudFileId`
      if (getServer() && !cloudStorage.isKeptOnDevice()) {
        setSyncingMode('enabled');
      } else {
        setSyncingMode('disabled');
      }

      await asyncStorage.setItem('lastBudget', id);

      await cloudStorage.possiblyUpload();
    }
  } else {
    // we're in a test - disable the sync
    setSyncingMode('disabled');
  }

  app.events.emit('load-budget', { id });

  return {};
}

async function uploadFileWeb({
  filename,
  contents,
}: {
  filename: string;
  contents: ArrayBuffer;
}) {
  if (!Platform.isBrowser) {
    return null;
  }

  const safeName = filename.split(/[/\\]/).pop()?.replaceAll('\0', '');
  if (!safeName || safeName === '.' || safeName === '..') {
    throw new Error('Invalid upload filename');
  }
  await fs.writeFile(fs.join('/uploads', safeName), contents);
  return {};
}

async function getBackups({ id }) {
  return getAvailableBackups(id);
}

async function loadBackup({ id, backupId }) {
  await _loadBackup(id, backupId);
}

async function makeBackup({ id }) {
  await _makeBackup(id);
}

async function getLastOpenedBackup() {
  const id = await asyncStorage.getItem('lastBudget');
  if (id && id !== '') {
    const budgetDir = fs.getBudgetDir(id);

    // We never want to give back a budget that does not exist on the
    // filesystem anymore, so first check that it exists
    if (await fs.exists(budgetDir)) {
      return id;
    }
  }
  return null;
}
