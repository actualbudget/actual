import { createApp } from '#server/app';
import * as db from '#server/db';

import { repairSync as _repairSync } from './repair';
import { resetSync as _resetSync } from './reset';

import { fullSync, getIsInSyncWithServer, waitForPostSyncWork } from '.';

export type SyncHandlers = {
  sync: typeof sync;
  'sync-reset': typeof resetSync;
  'sync-repair': typeof repairSync;
  'sync-message-count': typeof getMessageCount;
};

export const app = createApp<SyncHandlers>();
app.method('sync', sync);
app.method('sync-reset', resetSync);
app.method('sync-repair', repairSync);
app.method('sync-message-count', getMessageCount);

async function sync() {
  const result = await fullSync();
  await waitForPostSyncWork();
  return result;
}

async function resetSync() {
  return await _resetSync();
}

async function repairSync() {
  await _repairSync();
}

// The length of the sync history, or `null` when the open budget is not
// known to be in step with the server (resetting sync is not safe then).
//
// Messages are only ever deleted all at once (by a sync reset), so the highest
// id is the count, without the full index scan `COUNT(*)` needs.
async function getMessageCount(): Promise<number | null> {
  if (!getIsInSyncWithServer()) {
    return null;
  }
  const row = db.firstSync<{ count: number | null }>(
    'SELECT MAX(id) AS count FROM messages_crdt',
  );
  return row?.count ?? 0;
}
