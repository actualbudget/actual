import type * as T from '#platform/server/asyncStorage/index-types';
import type { GlobalPrefsJson } from '#types/prefs';

const store: GlobalPrefsJson = {};

export const init: T.Init = function () {
  // No need to initialise in tests
};

export const getItem: T.GetItem = async function (key) {
  return store[key];
};

export const setItem: T.SetItem = async function (key, value) {
  store[key] = value;
};

export const removeItem: T.RemoveItem = async function (key) {
  delete store[key];
};

export async function multiGet<K extends readonly (keyof GlobalPrefsJson)[]>(
  keys: K,
): Promise<{ [P in K[number]]: GlobalPrefsJson[P] }> {
  return Object.fromEntries(keys.map(key => [key, store[key]])) as {
    [P in K[number]]: GlobalPrefsJson[P];
  };
}

export const multiSet: T.MultiSet = async function (keyValues) {
  keyValues.forEach(function ([key, value]) {
    store[key] = value;
  });
};

export const multiRemove: T.MultiRemove = async function (keys) {
  keys.forEach(function (key) {
    delete store[key];
  });
};
