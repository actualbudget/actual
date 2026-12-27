import request from 'supertest';

import { handlers } from '#app-enablebanking/app-enablebanking';
import { enableBankingService } from '#app-enablebanking/services/enablebanking-service';

describe('repeated /auth_callback requests', () => {
  const createSession = vi.spyOn(enableBankingService, 'createSession');

  beforeEach(() => {
    // Enable Banking only accepts a code once
    const usedCodes = new Set<string>();
    createSession.mockReset().mockImplementation(async code => {
      if (usedCodes.has(code)) {
        throw new Error('Session is already authorized');
      }
      usedCodes.add(code);
      await new Promise(resolve => setTimeout(resolve, 20));
      if (code.startsWith('bad')) {
        throw new Error('Invalid code');
      }
      return { session_id: `session-${code}`, accounts: [] };
    });
  });

  afterAll(() => createSession.mockRestore());

  const callback = (query: { code: string; state: string }) =>
    request(handlers).get('/auth_callback').query(query);

  it('share one session when they overlap', async () => {
    const query = { code: 'overlap', state: 'overlap' };

    const responses = await Promise.all([callback(query), callback(query)]);

    expect(responses.map(res => res.status)).toEqual([200, 200]);
    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('share one session when the second comes later', async () => {
    const query = { code: 'later', state: 'later' };

    await callback(query).expect(200);
    await callback(query).expect(200);

    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('share a failure', async () => {
    const query = { code: 'bad-code', state: 'failure' };

    await callback(query).expect(500);
    await callback(query).expect(500);

    expect(createSession).toHaveBeenCalledTimes(1);
  });

  it('do not hold back a new code for the same state', async () => {
    await callback({ code: 'bad-first', state: 'retry' }).expect(500);
    await callback({ code: 'second', state: 'retry' }).expect(200);

    expect(createSession).toHaveBeenCalledTimes(2);
  });
});
