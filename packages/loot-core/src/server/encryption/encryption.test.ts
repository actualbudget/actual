import { DEFAULT_KEY_DERIVATION, LEGACY_KEY_DERIVATION } from './kdf';

import * as encryption from '.';

afterEach(() => encryption.unloadAllKeys());

describe('Encryption', () => {
  test('should encrypt and decrypt', async () => {
    const key = await encryption.createKey({
      id: 'foo',
      password: 'mypassword',
      salt: 'salt',
    });
    await encryption.loadKey(key);

    const data = await encryption.encrypt('hello', 'foo');

    const output = await encryption.decrypt(data.value, data.meta);
    expect(output.toString()).toBe('hello');
  });

  // Fixed vectors: every platform has to derive the same key from the same
  // password, and legacy keys have to keep opening existing files.
  test('should derive a legacy key', async () => {
    const key = await encryption.createKey({
      id: 'foo',
      password: 'mypassword',
      salt: 'salt',
      kdf: LEGACY_KEY_DERIVATION,
    });

    expect(key.serialize().base64).toBe(
      'N66ge6KZv3TTxCExlrc4AghMCeKN7wv5gnk3K+Qq28M=',
    );
  });

  test('should derive new keys with the default settings', async () => {
    const explicit = await encryption.createKey({
      id: 'foo',
      password: 'mypassword',
      salt: 'salt',
      kdf: DEFAULT_KEY_DERIVATION,
    });
    const implicit = await encryption.createKey({
      id: 'foo',
      password: 'mypassword',
      salt: 'salt',
    });

    expect(explicit.serialize().base64).toBe(
      'jCalRnmxxPQnUMwm+ijxmlfFvMPpojZLCANaEjCIeKk=',
    );
    expect(implicit.serialize().base64).toBe(explicit.serialize().base64);
  });
});
