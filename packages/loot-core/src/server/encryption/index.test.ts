import { DEFAULT_KEY_DERIVATION } from './kdf';

import * as encryption from '.';

afterEach(() => encryption.unloadAllKeys());

describe('Encryption', () => {
  test('should encrypt and decrypt', async () => {
    const key = await encryption.createKey({
      id: 'foo',
      password: 'mypassword',
      salt: 'salt',
      kdf: DEFAULT_KEY_DERIVATION,
    });
    await encryption.loadKey(key);

    const data = await encryption.encrypt(Buffer.from('hello'), 'foo');

    const output = await encryption.decrypt(data.value, data.meta);
    expect(output.toString()).toBe('hello');
  });
});
