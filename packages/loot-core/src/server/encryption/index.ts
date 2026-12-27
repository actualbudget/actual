import { v4 as uuidv4 } from 'uuid';

import * as internals from '#server/encryption/encryption-internals';
import type {
  EncryptionMeta,
  KeyValue,
} from '#server/encryption/encryption-internals';

import type { KeyDerivation } from './kdf';

// A key as it is saved in async storage (`encrypt-keys`)
type SerializedKey = {
  id: string;
  base64: string;
};

// A map of all possible master encryption keys to use, keyed by
// unique id
let keys: Record<string, Key> = {};

class Key {
  id: string;
  value: KeyValue;

  constructor({ id, value }: { id?: string | null; value: KeyValue }) {
    this.id = id || uuidv4();
    this.value = value;
  }

  getId() {
    return this.id;
  }

  getValue() {
    return this.value;
  }

  serialize(): SerializedKey {
    return {
      id: this.id,
      base64: this.value.base64,
    };
  }
}

export type { Key };

export function getKey(keyId: string | null | undefined) {
  if (keyId == null || keys[keyId] == null) {
    throw new Error('missing-key');
  }
  return keys[keyId];
}

export function hasKey(keyId: string) {
  return keyId in keys;
}

export async function encrypt(value: Uint8Array<ArrayBuffer>, keyId: string) {
  return internals.encrypt(getKey(keyId), value);
}

export async function decrypt(
  encrypted: Buffer,
  // Without a key id, decrypting fails with `missing-key`
  meta: Omit<EncryptionMeta, 'keyId'> & { keyId: string | null | undefined },
) {
  return internals.decrypt(getKey(meta.keyId), encrypted, meta);
}

export function randomBytes(n: number) {
  return internals.randomBytes(n);
}

export async function loadKey(key: Key | SerializedKey) {
  let keyInstance;
  if (!(key instanceof Key)) {
    keyInstance = new Key({
      id: key.id,
      value: await internals.importKey(key.base64),
    });
  } else {
    keyInstance = key;
  }

  keys[keyInstance.getId()] = keyInstance;
}

export function unloadKey(key: Key) {
  delete keys[key.getId()];
}

export function unloadAllKeys() {
  keys = {};
}

export async function createKey({
  id,
  password,
  salt,
  kdf,
}: {
  id?: string | null;
  password: string;
  salt: string;
  // Required on purpose: an existing key has to be derived with the settings
  // it was created with, which are not necessarily the current defaults.
  kdf: KeyDerivation;
}) {
  const value = await internals.createKey({
    secret: password,
    salt,
    iterations: kdf.iterations,
  });
  return new Key({ id, value });
}
