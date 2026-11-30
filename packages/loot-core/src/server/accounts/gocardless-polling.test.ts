import * as asyncStorage from '#platform/server/asyncStorage';
import { post } from '#server/post';
import { getServer } from '#server/server-config';

import { app } from './app';

vi.mock('#platform/server/asyncStorage', () => ({ getItem: vi.fn() }));
vi.mock('#server/post', () => ({ post: vi.fn(), get: vi.fn(), del: vi.fn() }));
vi.mock('#server/server-config', () => ({ getServer: vi.fn() }));

const TEN_MINUTES = 1000 * 60 * 10;

describe('gocardless-poll-web-token', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(asyncStorage.getItem).mockResolvedValue('token');
    vi.mocked(getServer).mockReturnValue({
      GOCARDLESS_SERVER: 'http://gocardless',
    } as ReturnType<typeof getServer>);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  const poll = () =>
    app.handlers['gocardless-poll-web-token']({ requisitionId: 'req' });

  it('keeps polling past ten minutes and resolves once GoCardless answers', async () => {
    vi.mocked(post).mockResolvedValue(null);

    let result: unknown;
    void poll().then(r => (result = r));

    await vi.advanceTimersByTimeAsync(TEN_MINUTES + 60_000);
    expect(result).toBeUndefined();

    vi.mocked(post).mockResolvedValue({ accounts: [] });
    await vi.advanceTimersByTimeAsync(3000);

    expect(result).toEqual({ data: { accounts: [] } });
  });

  it('surfaces an error from GoCardless', async () => {
    vi.mocked(post).mockResolvedValue({
      error_code: 'X',
      error_type: 'Boom',
    });

    await expect(poll()).resolves.toEqual({
      error: 'unknown',
      message: 'Boom',
    });
  });

  it('ends the wait when a poll request fails', async () => {
    vi.mocked(post).mockRejectedValue(new Error('network-failure'));

    await expect(poll()).resolves.toEqual({
      error: 'unknown',
      message: 'network-failure',
    });
  });

  it('ends an earlier poll when a new one starts', async () => {
    vi.mocked(post).mockResolvedValue(null);

    let first: unknown;
    void app.handlers['gocardless-poll-web-token']({
      requisitionId: 'first',
    }).then(r => (first = r));
    await vi.advanceTimersByTimeAsync(0);

    void app.handlers['gocardless-poll-web-token']({ requisitionId: 'second' });
    await vi.advanceTimersByTimeAsync(0);
    vi.mocked(post).mockClear();

    await vi.advanceTimersByTimeAsync(9000);

    const polledIds = vi
      .mocked(post)
      .mock.calls.map(
        call => (call[1] as { requisitionId: string }).requisitionId,
      );
    expect(polledIds.length).toBeGreaterThan(0);
    expect(polledIds.every(id => id === 'second')).toBe(true);
    expect(first).toEqual({
      error: 'unknown',
      message: 'Linking was restarted',
    });
  });
});
