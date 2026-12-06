import { logger } from '#platform/server/log';
import { dedupeBankSyncTransactions } from '#server/accounts/sync';
import { createApp } from '#server/app';

import { repairSync as _repairSync } from './repair';
import { resetSync as _resetSync } from './reset';

import { checkSyncingMode, fullSync } from '.';

export type SyncHandlers = {
  sync: typeof sync;
  'sync-reset': typeof resetSync;
  'sync-repair': typeof repairSync;
};

export const app = createApp<SyncHandlers>();
app.method('sync', sync);
app.method('sync-reset', resetSync);
app.method('sync-repair', repairSync);

async function sync() {
  const result = await fullSync();

  // A bank sync that raced with another client leaves duplicate rows
  // behind (same financial_id, different ids). They only become visible
  // locally once the other client's messages arrive in this sync, so
  // clean them up right after the merge. This must never break syncing
  // itself, so a failure here is logged and swallowed.
  if ('messages' in result && checkSyncingMode('enabled')) {
    try {
      await dedupeBankSyncTransactions();
    } catch (e) {
      logger.log('Failed to dedupe bank-sync transactions:', e);
    }
  }

  return result;
}

async function resetSync() {
  return await _resetSync();
}

async function repairSync() {
  await _repairSync();
}
