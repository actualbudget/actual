import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { lookupFrankfurter, resetFrankfurterState } from './frankfurter';

// The platform module captures fetch at load; read the stubbed global per call.
vi.mock('#platform/server/fetch', () => ({
  fetchQuiet: (input: RequestInfo | URL, init?: RequestInit) =>
    globalThis.fetch(input, init),
}));

const day = '2026-12-01';
const url = (base: string, quote: string, date = day) =>
  `https://api.frankfurter.dev/v2/rates?base=${base}&quotes=${quote}&date=${date}`;
const rows = (rate: number, date = day, base = 'USD', quote = 'BTC') =>
  JSON.stringify([{ date, base, quote, rate }]);

function reply(body: string, status = 200, headers?: HeadersInit) {
  const fetcher = vi.fn<typeof fetch>(
    async () => new Response(body, { status, headers }),
  );
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

function lookup(base = 'USD', quote = 'BTC', date = day, serverUrl?: string) {
  return lookupFrankfurter(
    { base, quote, date },
    {
      signal: new AbortController().signal,
      settings: serverUrl ? { serverUrl } : {},
    },
  );
}

beforeEach(() => {
  resetFrankfurterState();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-05T12:00:00'));
  vi.stubGlobal('currentDay', '2026-12-05');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Frankfurter v2 lookup', () => {
  it('keeps a rate above 1 from one request', async () => {
    const fetcher = reply(rows(159.84, day, 'USD', 'JPY'));
    expect(await lookup('USD', 'JPY')).toEqual({
      status: 'ok',
      rate: '159.84',
    });
    expect(fetcher.mock.calls.map(call => String(call[0]))).toEqual([
      url('USD', 'JPY'),
    ]);
  });

  it('inverts the reverse pair when the direct rate is below 1', async () => {
    const fetcher = vi.fn<typeof fetch>(async input =>
      String(input) === url('USD', 'BTC')
        ? new Response(rows(0.000016529))
        : new Response(rows(60501, day, 'BTC', 'USD')),
    );
    vi.stubGlobal('fetch', fetcher);
    expect(await lookup()).toEqual({ status: 'ok', rate: '0.000016528652419' });
    expect(fetcher.mock.calls.map(call => String(call[0]))).toEqual([
      url('USD', 'BTC'),
      url('BTC', 'USD'),
    ]);
  });

  it('keeps the direct rate when the reverse pair fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async input =>
        String(input) === url('USD', 'BTC')
          ? new Response(rows(0.000016529))
          : new Response('x', { status: 500 }),
      ),
    );
    expect(await lookup()).toEqual({ status: 'ok', rate: '0.000016529' });
  });

  it('treats an earlier answered date as not published', async () => {
    reply(rows(143.67, '1989-12-30', 'USD', 'JPY'));
    expect(await lookup('USD', 'JPY', '1990-01-01')).toEqual({
      status: 'missing',
      reason: 'snapshot-not-found',
    });
  });

  it('reports an uncovered currency as omitted', async () => {
    reply('{"status":422,"message":"invalid currency: XYZ"}', 422);
    expect(await lookup('USD', 'XYZ')).toEqual({
      status: 'missing',
      reason: 'quote-omitted',
    });
  });

  it('reports an empty answer as not published', async () => {
    reply('[]');
    expect(await lookup()).toEqual({
      status: 'missing',
      reason: 'snapshot-not-found',
    });
  });

  it.each([
    [
      'a nonnumeric rate',
      JSON.stringify([{ date: day, base: 'USD', quote: 'BTC', rate: '1' }]),
    ],
    ['a zero rate', rows(0)],
    ['an object body', '{"rates":{}}'],
    ['a later date', rows(2, '2026-12-02')],
    ['an invalid date', rows(2, '2026-00-00')],
  ])('rejects %s as unavailable', async (_name, body) => {
    reply(body);
    expect(await lookup()).toEqual({ status: 'error', code: 'unavailable' });
  });

  it('holds requests until a 429 retry time', async () => {
    const fetcher = reply('slow down', 429, { 'retry-after': '120' });
    const retryAt = Date.now() + 120000;
    expect(await lookup()).toEqual({
      status: 'error',
      code: 'rate-limited',
      retryAt,
    });
    expect(await lookup()).toEqual({
      status: 'error',
      code: 'rate-limited',
      retryAt,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('reads a self-hosted server, and a 429 there leaves the public API usable', async () => {
    const fetcher = reply(rows(159.84, day, 'USD', 'JPY'));
    expect(
      await lookup('USD', 'JPY', day, 'http://fx.lan:8080/frankfurter/'),
    ).toEqual({ status: 'ok', rate: '159.84' });
    expect(String(fetcher.mock.calls[0][0])).toBe(
      `http://fx.lan:8080/frankfurter/v2/rates?base=USD&quotes=JPY&date=${day}`,
    );
    const bare = reply(rows(159.84, day, 'USD', 'JPY'));
    await lookup('USD', 'JPY', day, 'https://fx.lan/rates?#');
    expect(String(bare.mock.calls[0][0])).toBe(
      `https://fx.lan/rates/v2/rates?base=USD&quotes=JPY&date=${day}`,
    );
    reply('slow down', 429, { 'retry-after': '120' });
    await lookup('USD', 'JPY', day, 'http://fx.lan:8080');
    reply(rows(159.84, day, 'USD', 'JPY'));
    expect(await lookup('USD', 'JPY')).toEqual({
      status: 'ok',
      rate: '159.84',
    });
  });

  it('rejects a server setting that is not a plain http(s) URL', async () => {
    const fetcher = reply(rows(1));
    for (const setting of ['ftp://fx.lan', 'fx.lan', 'https://fx.lan/?a=1']) {
      expect(await lookup('USD', 'BTC', day, setting)).toEqual({
        status: 'error',
        code: 'unavailable',
      });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not request a future date or a network failure', async () => {
    const fetcher = reply(rows(1));
    expect(await lookup('USD', 'BTC', '2026-12-06')).toEqual({
      status: 'error',
      code: 'unavailable',
    });
    expect(fetcher).not.toHaveBeenCalled();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );
    expect(await lookup()).toEqual({ status: 'error', code: 'unavailable' });
  });
});
