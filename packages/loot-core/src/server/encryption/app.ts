import { v4 as uuidv4 } from 'uuid';

import * as asyncStorage from '#platform/server/asyncStorage';
import { logger } from '#platform/server/log';
import { createApp } from '#server/app';
import { post } from '#server/post';
import * as prefs from '#server/prefs';
import { getServer } from '#server/server-config';
import { makeTestMessage, resetSync } from '#server/sync';
import type { Budget } from '#types/budget';

import {
  DEFAULT_KEY_DERIVATION,
  isOutdatedKeyDerivation,
  parseKeyDerivation,
} from './kdf';
import type { KeyDerivation } from './kdf';

import * as encryption from '.';

export type EncryptionHandlers = {
  'key-make': typeof keyMake;
  'key-test': typeof keyTest;
  'key-needs-upgrade': typeof keyNeedsUpgrade;
};

export const app = createApp<EncryptionHandlers>();
app.method('key-make', keyMake);
app.method('key-test', keyTest);
app.method('key-needs-upgrade', keyNeedsUpgrade);

// A user can only enable/change their key with the file loaded. This
// will change in the future: during onboarding the user should be
// able to enable encryption. (Imagine if they are importing data from
// another source, they should be able to encrypt first)
async function keyMake({ password }: { password: string }) {
  if (!prefs.getPrefs().id) {
    throw new Error('key-make must be called with file loaded');
  }

  const salt = encryption.randomBytes(32).toString('base64');
  const id = uuidv4();
  const kdf = DEFAULT_KEY_DERIVATION;
  const key = await encryption.createKey({ id, password, salt, kdf });

  // Load the key
  await encryption.loadKey(key);

  // Make some test data to use if the key is valid or not
  const testContent = await makeTestMessage(key.getId());

  // Changing your key necessitates a sync reset as well. This will
  // clear all existing encrypted data from the server so you won't
  // have a mix of data encrypted with different keys.
  return await resetSync({
    key,
    salt,
    testContent: JSON.stringify({
      ...testContent,
      value: testContent.value.toString('base64'),
      // Other devices read this to derive the same key from the password
      kdf,
    }),
  });
}

type KeyTestContent = {
  value: string;
  meta: {
    keyId: string;
    algorithm: string;
    iv: string;
    authTag: string;
  };
  // `null` when this version of Actual cannot derive the key
  kdf: KeyDerivation | null;
};

async function fetchKeyInfo(
  cloudFileId: Budget['cloudFileId'],
): Promise<{ id: string | null; salt: string; test: string | null }> {
  const serverConfig = getServer();
  if (!serverConfig) {
    throw new Error('No sync server configured.');
  }
  return post(serverConfig.SYNC_SERVER + '/user-get-key', {
    token: await asyncStorage.getItem('user-token'),
    fileId: cloudFileId,
  });
}

function parseKeyTestContent(content: string): KeyTestContent {
  const test = JSON.parse(content);
  return { ...test, kdf: parseKeyDerivation(test.kdf) };
}

// This can be called both while a file is already loaded or not. This
// will see if a key is valid and if so save it off.
async function keyTest({
  cloudFileId,
  password,
}: {
  cloudFileId?: Budget['cloudFileId'];
  password: string;
}) {
  if (cloudFileId == null) {
    cloudFileId = prefs.getPrefs().cloudFileId;
  }

  let res: Awaited<ReturnType<typeof fetchKeyInfo>>;
  try {
    res = await fetchKeyInfo(cloudFileId);
  } catch (e) {
    logger.log(e);
    return { error: { reason: 'network' } };
  }

  const { id, salt, test: originalTest } = res;

  if (!originalTest) {
    return { error: { reason: 'old-key-style' } };
  }

  const test = parseKeyTestContent(originalTest);
  if (!test.kdf) {
    return { error: { reason: 'unsupported-key' } };
  }

  const key = await encryption.createKey({
    id,
    password,
    salt,
    kdf: test.kdf,
  });
  await encryption.loadKey(key);

  try {
    await encryption.decrypt(Buffer.from(test.value, 'base64'), test.meta);
  } catch (e) {
    logger.log(e);

    // Unload the key, it's invalid
    encryption.unloadKey(key);
    return { error: { reason: 'decrypt-failure' } };
  }

  // Persist key in async storage
  const keys = JSON.parse((await asyncStorage.getItem(`encrypt-keys`)) || '{}');
  keys[cloudFileId!] = key.serialize();
  await asyncStorage.setItem('encrypt-keys', JSON.stringify(keys));

  // Save the key id in prefs if the are loaded. If they aren't, we
  // are testing a key to download a file and when the file is
  // actually downloaded it will update the prefs with the latest key id
  if (prefs.getPrefs().id) {
    await prefs.savePrefs({ encryptKeyId: key.getId() });
  }

  return {};
}

// Whether the key of the loaded file was derived from its password with
// weaker settings than the ones new keys get. The only way to upgrade is to
// generate a new key, so this is used to nudge the user to do that. Returns
// `null` when the server could not be asked, so the caller can ask again.
async function keyNeedsUpgrade(): Promise<boolean | null> {
  const { cloudFileId, encryptKeyId } = prefs.getPrefs() || {};
  if (!cloudFileId || !encryptKeyId) {
    return false;
  }

  let res: Awaited<ReturnType<typeof fetchKeyInfo>>;
  try {
    res = await fetchKeyInfo(cloudFileId);
  } catch (e) {
    logger.log(e);
    return null;
  }

  // A different id means the key changed on another device; the sync flow
  // deals with that
  if (res.id !== encryptKeyId || !res.test) {
    return false;
  }

  try {
    return isOutdatedKeyDerivation(parseKeyTestContent(res.test).kdf);
  } catch (e) {
    logger.log(e);
    return false;
  }
}
