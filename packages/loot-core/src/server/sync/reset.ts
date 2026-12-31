import { captureException } from '#platform/exceptions';
import * as asyncStorage from '#platform/server/asyncStorage';
import * as connection from '#platform/server/connection';
import * as cloudStorage from '#server/cloud-storage';
import * as db from '#server/db';
import type { Key } from '#server/encryption';
import { runMutator } from '#server/mutators';
import * as prefs from '#server/prefs';

import { deleteStalePendingMessages } from './replay';
import { notifyDroppedMessages } from './utils';

// A new encryption key and what other devices need to check a password
// against it
type KeyState = {
  key: Key;
  salt: string;
  testContent: string;
};

type ResetSyncError = { reason: string; meta?: unknown };

function isResetSyncError(error: unknown): error is ResetSyncError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'reason' in error &&
    typeof error.reason === 'string' &&
    error.reason !== ''
  );
}

export async function resetSync(
  keyState?: KeyState,
): Promise<{ error?: ResetSyncError }> {
  if (!keyState) {
    // If we aren't resetting the key, make sure our key is up-to-date
    // so we don't accidentally upload a file encrypted with the wrong
    // key (or not encrypted at all)
    const { valid, error } = await cloudStorage.checkKey();
    if (error) {
      return { error };
    } else if (!valid) {
      return { error: { reason: 'file-has-new-key' } };
    }
  }

  const { error } = await cloudStorage.resetSyncState(keyState);
  if (error) {
    return { error };
  }

  // Resetting discards deferred newer-version messages for every
  // device; the user is warned afterwards via `notifyDroppedMessages`.
  // TODO: pre-reset confirmation dialog
  let discardedDeferredCount = 0;

  await runMutator(async () => {
    // Deferred messages belong to the discarded message log; replaying
    // them later would resurrect rows hard-deleted below. Stale rows go
    // first, uncounted, so only real losses feed the warning.
    deleteStalePendingMessages();
    discardedDeferredCount = Number(
      db.runQuery('DELETE FROM messages_pending').changes,
    );

    // TOOD: We could automatically generate the list of tables to
    // cleanup by looking at the schema
    //
    // Be VERY careful here since we are bulk deleting data. It should
    // never delete any data that doesn't have `tombstone = 1`
    db.execQuery(`
      DELETE FROM messages_crdt;
      DELETE FROM messages_clock;
      DELETE FROM transactions WHERE tombstone = 1;
      DELETE FROM accounts WHERE tombstone = 1;
      DELETE FROM payees WHERE tombstone = 1;
      DELETE FROM categories WHERE tombstone = 1;
      DELETE FROM category_groups WHERE tombstone = 1;
      DELETE FROM schedules WHERE tombstone = 1;
      DELETE FROM rules WHERE tombstone = 1;
      ANALYZE;
      VACUUM;
    `);
    await db.loadClock();
  });

  if (discardedDeferredCount > 0) {
    notifyDroppedMessages();
  }

  await prefs.savePrefs({
    groupId: null,
    lastSyncedTimestamp: null,
    lastUploaded: null,
  });

  if (keyState) {
    const { key } = keyState;
    const { cloudFileId } = prefs.getPrefs() ?? {};
    if (!cloudFileId) {
      // Not reachable: resetting the file on the server above needs it
      throw new Error('Cannot save the new key of a file without a cloud id');
    }

    // The key has changed, we need to update our local data to
    // store the new key

    // Persist key in async storage
    const keys = JSON.parse(
      (await asyncStorage.getItem(`encrypt-keys`)) || '{}',
    );
    keys[cloudFileId] = key.serialize();
    await asyncStorage.setItem('encrypt-keys', JSON.stringify(keys));

    // Save the key id in prefs
    await prefs.savePrefs({ encryptKeyId: key.getId() });
  }

  // Finally, upload the file to make it the "true" version that all
  // other clients need to pull down to get back in sync
  try {
    await cloudStorage.upload();
  } catch (e) {
    if (isResetSyncError(e)) {
      return { error: e };
    }
    captureException(e instanceof Error ? e : new Error(String(e)));
    return { error: { reason: 'upload-failure' } };
  } finally {
    connection.send('prefs-updated');
  }

  return {};
}
