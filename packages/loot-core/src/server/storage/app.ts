import * as asyncStorage from '#platform/server/asyncStorage';
import * as fs from '#platform/server/fs';
import { logger } from '#platform/server/log';
import * as sqlite from '#platform/server/sqlite';
import { createApp } from '#server/app';
import { app as mainApp } from '#server/main-app';
import { runHandler } from '#server/mutators';
import * as prefs from '#server/prefs';

export type StorageHandlers = {
  'storage-flush': typeof flushStorage;
  'storage-release': typeof releaseStorage;
  'storage-resume': typeof resumeStorage;
  'storage-info': typeof getStorageInfo;
  'storage-revert': typeof revertStorage;
  'storage-export-budget-ids': typeof exportBudgetIds;
  'storage-export-budget': typeof exportBudgetFiles;
};

export const app = createApp<StorageHandlers>();
app.method('storage-flush', flushStorage);
app.method('storage-release', releaseStorage);
app.method('storage-resume', resumeStorage);
app.method('storage-info', getStorageInfo);
app.method('storage-revert', revertStorage);
app.method('storage-export-budget-ids', exportBudgetIds);
app.method('storage-export-budget', exportBudgetFiles);

// Persist anything the storage layer is holding. The IndexedDB fallback
// writes lazily, so the client asks for this when the tab is hidden or
// about to unload.
async function flushStorage() {
  await sqlite.flushSqliteStorage();
  return 'ok' as const;
}

// Let go of storage handles and locks so a worker in another tab can take
// the budget over. The tab bridge asks for this right before terminating
// this worker, and a page that is leaving asks for it so that a frozen copy
// of the page holds nothing back; only the storage matters, the app state
// dies or relaunches with the page. A failed flush still lets go: the next
// worker must not wait on this one. No budget is opened from here on, so one
// that was still loading cannot take itself back.
async function releaseStorage() {
  try {
    await sqlite.flushSqliteStorage();
  } finally {
    await sqlite.releaseSqliteStorage();
  }
  return 'ok' as const;
}

// For a page that came back out of the back/forward cache with this worker,
// which may open budgets again
async function resumeStorage() {
  sqlite.resumeSqliteStorage();
  return 'ok' as const;
}

// Which storage this worker ended up using and, where the browser refused
// it OPFS, what the browser said
async function getStorageInfo() {
  return {
    backend: sqlite.getStorageBackend(),
    opfsError: sqlite.getOpfsError(),
  };
}

// Move every budget back to absurd-sql's layout so the next start can use
// the legacy engine. Closes the open budget first; a budget open in another
// tab holds its storage lock and makes this fail. Asked on behalf of one
// budget, by the report of its failed move, it is that budget's alone:
// no other budget is moved back, and it is refused while any other lives
// in the new storage, which is for the setting to move back. The next
// start then opens that budget. Otherwise that start opens the one
// opened last; a revert that fails leaves where the app starts as it was.
async function revertStorage({
  forBudget,
}: { forBudget?: string } = {}): Promise<
  | { ok: true }
  | { error: 'budget-in-use' | 'other-budgets-moved' | 'revert-failed' }
> {
  if (sqlite.getStorageBackend() === 'legacy') {
    return { ok: true };
  }
  const onlyPath =
    forBudget != null
      ? fs.join(fs.getBudgetDir(forBudget), 'db.sqlite')
      : undefined;
  if (onlyPath != null) {
    let hasOthersMoved: boolean;
    try {
      hasOthersMoved = await sqlite.hasMigratedSqliteFiles(undefined, onlyPath);
    } catch (error) {
      // Nothing was closed or moved yet
      logger.error('storage: could not look for other moved budgets', error);
      return { error: 'revert-failed' };
    }
    if (hasOthersMoved) {
      return { error: 'other-budgets-moved' };
    }
  }
  // The budget this worker has open; `lastBudget` is whichever budget any
  // tab opened last, kept only so the relaunch starts where the user was
  const openBudgetId = prefs.getPrefs()?.id;
  const lastBudget = await asyncStorage.getItem('lastBudget');
  let budgetToRestore = lastBudget;
  if (openBudgetId) {
    await runHandler(mainApp.handlers['close-budget'], undefined);
  }
  try {
    await sqlite.revertSqliteStorageToLegacy(onlyPath);
    // Another budget can have moved to the new storage since the check
    // above. It was left there, where the previous engine cannot read it
    if (onlyPath != null && (await sqlite.hasMigratedSqliteFiles())) {
      return { error: 'other-budgets-moved' };
    }
    budgetToRestore = forBudget ?? lastBudget;
    return { ok: true };
  } catch (error) {
    // The client still shows the budget this closed, so reopen it; a
    // failure to is logged, and the revert's own error still answers
    if (openBudgetId) {
      try {
        const reopened = await runHandler(mainApp.handlers['load-budget'], {
          id: openBudgetId,
        });
        if (reopened.error) {
          logger.error(
            'storage: could not reopen the budget after a failed revert',
            reopened.error,
          );
        }
      } catch (reopenError) {
        logger.error(
          'storage: could not reopen the budget after a failed revert',
          reopenError,
        );
      }
    }
    if (error instanceof sqlite.BudgetInUseError) {
      return { error: 'budget-in-use' };
    }
    logger.error('storage: revert to the legacy layout failed', error);
    return { error: 'revert-failed' };
  } finally {
    if (budgetToRestore) {
      try {
        await asyncStorage.setItem('lastBudget', budgetToRestore);
      } catch (restoreError) {
        // It only decides where the next launch starts, so the result
        // above stands
        logger.error(
          'storage: could not restore the last opened budget',
          restoreError,
        );
      }
    }
  }
}

// Every budget folder, for `storage-export-budget`
async function exportBudgetIds(): Promise<string[]> {
  const ids: string[] = [];
  for (const name of await fs.listDir(fs.getDocumentDir())) {
    if (await fs.exists(fs.join(fs.getBudgetDir(name), 'db.sqlite'))) {
      ids.push(name);
    }
  }
  return ids;
}

// The files of a budget exactly as stored, for moving it to another
// storage: a mobile app asks its previous backend, in the web view, for
// these and writes them where the native one keeps budgets. The spreadsheet
// cache is left out, since it is rebuilt when missing; so are folders
// (backups, which the web does not keep).
async function exportBudgetFiles({
  id,
}: {
  id: string;
}): Promise<Array<{ name: string; data: string | Uint8Array }>> {
  if (prefs.getPrefs()?.id === id) {
    // What is in memory has to reach the file first
    await runHandler(mainApp.handlers['close-budget'], undefined);
  }
  const budgetDir = fs.getBudgetDir(id);
  const files: Array<{ name: string; data: string | Uint8Array }> = [];
  for (const name of await fs.listDir(budgetDir)) {
    if (name === 'cache.sqlite') {
      continue;
    }
    const filepath = fs.join(budgetDir, name);
    // Each as the web's filesystem keeps it: databases as bytes, the rest
    // as text, which does not read back as bytes there
    if (name.endsWith('.sqlite')) {
      // The web's older storage only loads a database's contents once it
      // has been opened
      const db = await sqlite.openDatabase(filepath);
      try {
        files.push({ name, data: await fs.readFile(filepath, 'binary') });
      } finally {
        sqlite.closeDatabase(db);
      }
    } else if (name.endsWith('.json')) {
      files.push({ name, data: await fs.readFile(filepath) });
    }
  }
  return files;
}
