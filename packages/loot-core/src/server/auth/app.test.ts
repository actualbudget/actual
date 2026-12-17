import * as asyncStorage from '#platform/server/asyncStorage';
import { fetch } from '#platform/server/fetch';
import * as encryption from '#server/encryption';

import { app } from './app';

vi.unmock('#platform/server/asyncStorage');
vi.unmock('#server/post');
vi.mock('#platform/server/fetch', () => ({
  fetch: vi.fn(),
}));

const mockedFetch = vi.mocked(fetch);

describe('subscribe-sign-out', () => {
  const savedKey = {
    id: 'key-1',
    base64: Buffer.alloc(32, 1).toString('base64'),
  };
  const savedKeys = JSON.stringify({ 'cloud-1': savedKey });

  beforeEach(async () => {
    asyncStorage.init({ persist: false });
    encryption.unloadAllKeys();
    await encryption.loadKey(savedKey);
    await asyncStorage.multiSet([
      ['user-token', 'token-123'],
      ['encrypt-keys', savedKeys],
    ]);
  });

  afterEach(() => {
    encryption.unloadAllKeys();
  });

  it('keeps encryption keys by default', async () => {
    await app.handlers['subscribe-sign-out']();

    expect(await asyncStorage.getItem('user-token')).toBeUndefined();
    expect(await asyncStorage.getItem('encrypt-keys')).toBe(savedKeys);
    expect(encryption.hasKey('key-1')).toBe(true);
  });

  it('clears encryption keys when clearEncryptionKeys is true', async () => {
    await app.handlers['subscribe-sign-out']({ clearEncryptionKeys: true });

    expect(await asyncStorage.getItem('user-token')).toBeUndefined();
    expect(await asyncStorage.getItem('encrypt-keys')).toBeUndefined();
    expect(encryption.hasKey('key-1')).toBe(false);
  });
});

describe('subscribe-get-user', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    // Signed in to the server the test setup configures
    vi.spyOn(asyncStorage, 'getItem').mockResolvedValue('token');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('takes a server that does not answer in time to be out of reach', async () => {
    // Takes the request and never answers it: only being told to stop ends it
    mockedFetch.mockImplementation(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () =>
            reject(options.signal?.reason),
          );
        }),
    );

    const user = await app.handlers['subscribe-get-user']({ timeout: 10 });

    expect(user).toEqual({ offline: true });
    expect(mockedFetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  it('waits on the server for as long as it takes when given no time', async () => {
    mockedFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ status: 'ok', data: { userName: 'alex' } }),
      ),
    );

    const user = await app.handlers['subscribe-get-user']();

    expect(user).toMatchObject({ offline: false, userName: 'alex' });
    expect(mockedFetch.mock.calls[0][1]?.signal).toBeUndefined();
  });
});
