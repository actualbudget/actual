import { Timestamp } from '@actual-app/crdt';

import * as fs from '#platform/server/fs';
import type { MetadataPrefs } from '#types/prefs';

import { sendMessages } from './sync';
import type { Message } from './sync';

export const BUDGET_TYPES = ['tracking', 'envelope'] as const;
export type BudgetType = (typeof BUDGET_TYPES)[number];

export const UPCOMING_SCHEDULED_TRANSACTION_LENGTHS = [
  '1',
  '7',
  '14',
  '30',
] as const;
export type UpcomingScheduledTransactionLength =
  (typeof UPCOMING_SCHEDULED_TRANSACTION_LENGTHS)[number];

let prefs: MetadataPrefs | null = null;

export async function loadPrefs(id?: string): Promise<MetadataPrefs> {
  if (!id) {
    if (process.env.NODE_ENV === 'test') {
      prefs = getDefaultPrefs('test', 'test_LocalPrefs');
      return prefs;
    }
    throw new Error('loadPrefs called without a budget id');
  }

  const fullpath = fs.join(fs.getBudgetDir(id), 'metadata.json');

  let loadedPrefs: MetadataPrefs;
  try {
    loadedPrefs = JSON.parse(await fs.readFile(fullpath));
  } catch {
    // If the user messed something up, be flexible and allow them to
    // still load the budget database. Default the budget name to the
    // id.
    loadedPrefs = { id, budgetName: id };
  }

  // No matter what is in `id` field, force it to be the current id.
  // This makes it resilient to users moving around folders, etc
  loadedPrefs.id = id;
  prefs = loadedPrefs;
  return loadedPrefs;
}

export async function savePrefs(
  prefsToSet: MetadataPrefs,
  { avoidSync = false } = {},
): Promise<void> {
  if (!prefs) {
    throw new Error('savePrefs called before prefs were loaded');
  }
  Object.assign(prefs, prefsToSet);

  if (!avoidSync && prefsToSet.budgetName !== undefined) {
    // Sync whitelisted prefs
    const timestamp = Timestamp.send();
    if (!timestamp) {
      throw new Error('Cannot sync `budgetName`: the clock is not loaded');
    }

    const messages: Message[] = [
      {
        dataset: 'prefs',
        row: 'budgetName',
        column: 'value',
        value: prefsToSet.budgetName,
        timestamp,
      },
    ];

    await sendMessages(messages);
  }

  if (process.env.NODE_ENV !== 'test') {
    if (!prefs.id) {
      throw new Error('savePrefs called before prefs were loaded');
    }
    const prefsPath = fs.join(fs.getBudgetDir(prefs.id), 'metadata.json');
    await fs.writeFile(prefsPath, JSON.stringify(prefs));
  }
}

export function unloadPrefs(): void {
  prefs = null;
}

export function getPrefs(): MetadataPrefs {
  return prefs ?? {};
}

export function getDefaultPrefs(id: string, budgetName: string): MetadataPrefs {
  return { id, budgetName };
}
