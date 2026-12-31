import { addSyncListener } from '#server/sync';
import type { DataMap } from '#server/sync';

import * as db from './index';

// This file keeps all the mappings in memory so we can access it
// synchronously. This is primarily used in the rules system, but
// there may be other uses in the future. You don't need to worry
// about this generally; if you are querying transactions, ids are
// transparently mapped for you. But if you are building something
// that stores ids and later uses them, you need to remember to map
// the ids.
//
// IMPORTANT: `loadMappings` must be called first before other modules
// that listen for sync changes. This must be the first sync listener
// to run in case other listeners use this mapping table; otherwise
// they might see stale mappings.

let allMappings = new Map<string, string>();
let unlistenSync: (() => void) | undefined;

export async function loadMappings() {
  // The mappings are separated into tables specific to the type of
  // data. But you know, we really could keep a global mapping table.
  const categories = (
    await db.all<db.DbCategoryMapping>('SELECT * FROM category_mapping')
  ).map(r => [r.id, r.transferId] as const);
  const payees = (
    await db.all<db.DbPayeeMapping>('SELECT * FROM payee_mapping')
  ).map(r => [r.id, r.targetId] as const);

  // All ids are unique, so we can just keep a global table of mappings
  allMappings = new Map(categories.concat(payees));

  if (unlistenSync) {
    unlistenSync();
  }
  unlistenSync = addSyncListener(onApplySync);
}

function onApplySync(_oldValues: DataMap, newValues: DataMap) {
  newValues.forEach((items, table) => {
    if (table.indexOf('mapping') !== -1) {
      const field = table === 'category_mapping' ? 'transferId' : 'targetId';

      items.forEach(newValue => {
        const mappedId = newValue[field];
        if (typeof mappedId === 'string') {
          allMappings.set(newValue.id, mappedId);
        } else {
          // Without a target the id maps to itself, like an unknown id
          allMappings.delete(newValue.id);
        }
      });
    }
  });
}

export function getMappings() {
  return allMappings;
}

export function getMapping(id: string) {
  return allMappings.get(id) || null;
}
