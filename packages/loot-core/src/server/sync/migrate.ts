import { Timestamp } from '@actual-app/crdt';

import { addSyncListener, applyMessages } from './index';
import type { DataMap, Message } from './index';

function migrateParentIds(_oldValues: DataMap, newValues: DataMap) {
  newValues.forEach((items, table) => {
    if (table === 'transactions') {
      const toApply: Message[] = [];

      items.forEach(newValue => {
        if (
          newValue.isChild === 1 &&
          newValue.parent_id == null &&
          newValue.id.includes('/')
        ) {
          const parentId = newValue.id.split('/')[0];
          const timestamp = Timestamp.send();
          if (!timestamp) {
            throw new Error('Cannot set `parent_id`: the clock is not loaded');
          }

          toApply.push({
            dataset: 'transactions',
            row: newValue.id,
            column: 'parent_id',
            value: parentId,
            timestamp,
          });
        }
      });

      if (toApply.length > 0) {
        void applyMessages(toApply);
      }
    }
  });
}

let _unlisten: (() => void) | null = null;
export function listen() {
  unlisten();
  _unlisten = addSyncListener(migrateParentIds);
}

export function unlisten() {
  if (_unlisten) {
    _unlisten();
    _unlisten = null;
  }
}
