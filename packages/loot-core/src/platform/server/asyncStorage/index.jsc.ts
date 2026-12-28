import { getNativeHost } from '#platform/server/jsc/native';
import { logger } from '#platform/server/log';
import type { GlobalPrefsJson } from '#types/prefs';

import type * as T from './index-types';

// Global preferences for the backend running in JavaScriptCore inside the
// iOS app: one JSON file in the app's container, as in the desktop app. It
// is held in memory and written whole on every change; the host replaces
// the file in one step, so a write that is cut short leaves the old one.

type Store = Partial<Record<keyof GlobalPrefsJson, unknown>>;

let store: Store = {};
let persisted = true;

function storePath(): string {
  return `${getNativeHost().dataDir}/global-store.json`;
}

function save() {
  if (persisted) {
    getNativeHost().fs.write(storePath(), JSON.stringify(store));
  }
}

export const init: T.Init = function ({ persist = true } = {}) {
  persisted = persist;
  store = {};
  const { fs } = getNativeHost();
  if (!persist || !fs.exists(storePath())) {
    return;
  }
  try {
    const parsed: unknown = JSON.parse(fs.readText(storePath()));
    if (parsed !== null && typeof parsed === 'object') {
      store = parsed;
    }
  } catch (error) {
    // Defaults for this session only: writing them would replace a file
    // that may read fine on the next launch
    logger.error('Could not read global preferences, using defaults', error);
    persisted = false;
  }
};

export async function getItem<K extends keyof GlobalPrefsJson>(
  key: K,
): Promise<GlobalPrefsJson[K]> {
  return store[key] as GlobalPrefsJson[K];
}

export const setItem: T.SetItem = async function (key, value) {
  store[key] = value;
  save();
};

export const removeItem: T.RemoveItem = async function (key) {
  delete store[key];
  save();
};

export async function multiGet<K extends readonly (keyof GlobalPrefsJson)[]>(
  keys: K,
): Promise<{ [P in K[number]]: GlobalPrefsJson[P] }> {
  const result: Store = {};
  for (const key of keys) {
    result[key] = store[key];
  }
  return result as { [P in K[number]]: GlobalPrefsJson[P] };
}

export const multiSet: T.MultiSet = async function (keyValues) {
  for (const [key, value] of keyValues) {
    store[key] = value;
  }
  save();
};

export const multiRemove: T.MultiRemove = async function (keys) {
  for (const key of keys) {
    delete store[key];
  }
  save();
};
