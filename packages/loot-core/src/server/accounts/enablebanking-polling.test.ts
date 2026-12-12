import * as asyncStorage from '#platform/server/asyncStorage';
import { PostError } from '#server/errors';
import { post } from '#server/post';
import { getServer } from '#server/server-config';

import { app } from './app';

vi.mock('#platform/server/asyncStorage', () => ({ getItem: vi.fn() }));
vi.mock('#server/post', () => ({ post: vi.fn(), get: vi.fn(), del: vi.fn() }));
vi.mock('#server/server-config', () => ({ getServer: vi.fn() }));

const FIVE_MINUTES = 5 * 60 * 1000;

describe('enablebanking-poll-auth', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(asyncStorage.getItem).mockResolvedValue('token');
    vi.mocked(getServer).mockReturnValue({
      ENABLEBANKING_SERVER: 'http://enablebanking',
    } as ReturnType<typeof getServer>);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  const poll = () =>
    app.handlers['enablebanking-poll-auth']({ state: 'the-state' });

  it('asks the server for a short wait', async () => {
    vi.mocked(post).mockResolvedValue({ accounts: [] });

    await poll();

    expect(post).toHaveBeenCalledWith(
      'http://enablebanking/poll-auth',
      { state: 'the-state', shortPoll: true },
      { 'X-ACTUAL-TOKEN': 'token' },
      310000,
      expect.any(AbortSignal),
    );
  });

  it('polls again while the server answers pending', async () => {
    vi.mocked(post)
      .mockResolvedValueOnce({ pending: true })
      .mockResolvedValueOnce({ pending: true })
      .mockResolvedValueOnce({ session_id: 's', accounts: [] });

    await expect(poll()).resolves.toEqual({ session_id: 's', accounts: [] });
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('gives up after five minutes of pending answers', async () => {
    vi.mocked(post).mockImplementation(async () => {
      vi.advanceTimersByTime(25_000);
      return { pending: true };
    });

    await expect(poll()).resolves.toEqual({ error: 'Polling timed out' });
    expect(vi.mocked(post).mock.calls.length).toBe(FIVE_MINUTES / 25_000);
  });

  it('bounds later requests by what is left of the five minutes', async () => {
    vi.mocked(post)
      .mockImplementationOnce(async () => {
        vi.advanceTimersByTime(FIVE_MINUTES - 10_000);
        return { pending: true };
      })
      .mockImplementationOnce(async () => {
        vi.advanceTimersByTime(10_000);
        throw new PostError('network-failure');
      });

    await expect(poll()).resolves.toEqual({ error: 'Polling timed out' });
    expect(vi.mocked(post).mock.calls[1][3]).toBe(10_000);
  });

  it('passes through the answer of a server that predates short waits', async () => {
    vi.mocked(post).mockResolvedValue({ error: 'Polling timed out' });

    await expect(poll()).resolves.toEqual({ error: 'Polling timed out' });
    expect(post).toHaveBeenCalledTimes(1);
  });
});
