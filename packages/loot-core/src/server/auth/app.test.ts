import * as asyncStorage from '#platform/server/asyncStorage';
import { fetch } from '#platform/server/fetch';

import { app } from './app';

vi.unmock('#server/post');
vi.mock('#platform/server/fetch', () => ({
  fetch: vi.fn(),
}));

const mockedFetch = vi.mocked(fetch);

describe('subscribe-get-user', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    // Signed in to the server the test setup configures
    vi.mocked(asyncStorage.getItem).mockResolvedValue('token');
  });

  afterEach(() => {
    vi.mocked(asyncStorage.getItem).mockReset();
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
