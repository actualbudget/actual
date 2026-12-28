import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { handlers } from '#app-enablebanking/app-enablebanking';
import { enableBankingService } from '#app-enablebanking/services/enablebanking-service';

vi.mock('#util/validate-budget-session', () => ({
  validateGlobalBankSyncSession: (
    _req: unknown,
    _res: unknown,
    next: () => void,
  ) => next(),
}));

vi.mock('../../util/middlewares', () => ({
  requestLoggerMiddleware: (_req: unknown, _res: unknown, next: () => void) =>
    next(),
  validateSessionMiddleware: (_req: unknown, _res: unknown, next: () => void) =>
    next(),
}));

const session = { session_id: 'session', accounts: [] };

function callback(query: { code: string; state: string }) {
  return request(handlers).get('/auth_callback').query(query);
}

describe('repeated /auth_callback requests', () => {
  afterEach(() => vi.restoreAllMocks());

  it('exchanges a code once for concurrent requests', async () => {
    let finish!: () => void;
    const createSession = vi
      .spyOn(enableBankingService, 'createSession')
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            finish = () => resolve(session);
          }),
      )
      .mockRejectedValue(new Error('Session is already authorized'));
    const query = { code: 'concurrent-code', state: 'concurrent-state' };

    const first = callback(query).then(res => res.status);
    const second = callback(query).then(res => res.status);
    await vi.waitFor(() => expect(createSession).toHaveBeenCalled());
    await new Promise(resolve => setTimeout(resolve, 100));
    finish();

    expect(await Promise.all([first, second])).toEqual([200, 200]);
    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('reuses a successful exchange for a later request', async () => {
    const createSession = vi
      .spyOn(enableBankingService, 'createSession')
      .mockResolvedValueOnce(session)
      .mockRejectedValue(new Error('Session is already authorized'));
    const query = { code: 'repeat-code', state: 'repeat-state' };

    await callback(query).expect(200);
    await callback(query).expect(200);

    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed exchange', async () => {
    const createSession = vi
      .spyOn(enableBankingService, 'createSession')
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(session);
    const query = { code: 'retry-code', state: 'retry-state' };

    await callback(query).expect(500);
    await callback(query).expect(200);

    expect(createSession).toHaveBeenCalledTimes(2);
  });

  it('keeps a successful retry when the failed attempt expires', async () => {
    vi.spyOn(enableBankingService, 'createSession')
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(session);
    const query = { code: 'expiry-code', state: 'expiry-state' };
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
      shouldAdvanceTime: true,
    });

    try {
      await callback(query).expect(500);
      await vi.advanceTimersByTimeAsync(20_000);
      await callback(query).expect(200);
      await vi.advanceTimersByTimeAsync(15_000);

      // A lost result would leave this request waiting and fail the test.
      const poll = await request(handlers)
        .post('/poll-auth')
        .send({ state: query.state, shortPoll: true })
        .expect(200);
      expect(poll.body.data).not.toHaveProperty('pending');
    } finally {
      vi.useRealTimers();
    }
  });
});
