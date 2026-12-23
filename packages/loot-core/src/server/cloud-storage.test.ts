import type { Mock } from 'vitest';

const { mockedFetch, mockedGetItem, mockedRemoveItem, mockedGetPrefs } =
  vi.hoisted(
    (): {
      mockedFetch: Mock;
      mockedGetItem: Mock;
      mockedRemoveItem: Mock;
      mockedGetPrefs: Mock;
    } => ({
      mockedFetch: vi.fn(),
      mockedGetItem: vi.fn(),
      mockedRemoveItem: vi.fn(),
      mockedGetPrefs: vi.fn(),
    }),
  );

vi.unmock('#server/post');
vi.unmock('./post');

vi.mock('#platform/server/fetch', () => ({
  fetch: mockedFetch,
}));

vi.mock('#platform/server/asyncStorage', () => ({
  getItem: mockedGetItem,
  removeItem: mockedRemoveItem,
}));

vi.mock('./prefs', () => ({
  getPrefs: mockedGetPrefs,
  savePrefs: vi.fn(),
}));

describe('listRemoteFiles', () => {
  beforeEach(() => {
    vi.resetModules();
    mockedFetch.mockReset();
    mockedGetItem.mockReset().mockResolvedValue('stale-token');
    mockedRemoveItem.mockReset();
    mockedGetPrefs.mockReset().mockReturnValue({});
  });

  it('removes a token whose server session no longer exists', async () => {
    mockedFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'error',
          reason: 'unauthorized',
          details: 'token-not-found',
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    const { setServer } = await import('./server-config');
    setServer('https://test.env');
    const { listRemoteFiles } = await import('./cloud-storage');
    await listRemoteFiles();

    expect(mockedGetItem).toHaveBeenCalledWith('user-token');
    expect(mockedFetch).toHaveBeenCalledOnce();
    expect(mockedRemoveItem).toHaveBeenCalledWith('user-token');
  });

  it('removes an expired token reported by an older server', async () => {
    mockedFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'error',
          data: { reason: 'token-expired' },
        }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    const { setServer } = await import('./server-config');
    setServer('https://test.env');
    const { listRemoteFiles } = await import('./cloud-storage');
    await listRemoteFiles();

    expect(mockedRemoveItem).toHaveBeenCalledWith('user-token');
  });

  it('keeps an API key when an endpoint rejects it as token-not-found', async () => {
    // API keys do not expire and are only accepted on allowlisted
    // endpoints; a 401 from any other endpoint must not discard the key.
    mockedGetItem.mockResolvedValue('actual_' + 'a'.repeat(43));
    mockedFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'error',
          reason: 'unauthorized',
          details: 'token-not-found',
        }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    const { setServer } = await import('./server-config');
    setServer('https://test.env');
    const { listRemoteFiles } = await import('./cloud-storage');
    await listRemoteFiles();

    expect(mockedRemoveItem).not.toHaveBeenCalled();
  });
});

describe('possiblyUpload', () => {
  beforeEach(() => {
    vi.resetModules();
    mockedFetch.mockReset();
    mockedGetItem.mockReset();
    mockedRemoveItem.mockReset();
    mockedGetPrefs.mockReset().mockReturnValue({
      cloudFileId: 'file-id',
      groupId: 'group-id',
      lastUploaded: '2020-01-01',
    });
  });

  it('does not attempt a background upload with an API key', async () => {
    mockedGetItem.mockResolvedValue('actual_' + 'a'.repeat(43));

    const { setServer } = await import('./server-config');
    setServer('https://test.env');
    const { possiblyUpload } = await import('./cloud-storage');
    await possiblyUpload();

    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
