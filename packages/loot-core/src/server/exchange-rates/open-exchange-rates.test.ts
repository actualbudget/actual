import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  lookupOpenExchangeRates,
  resetOpenExchangeRatesState,
} from './open-exchange-rates';

// The platform module captures fetch at load; read the stubbed global per call.
vi.mock('#platform/server/fetch', () => ({
  fetchQuiet: (input: RequestInfo | URL, init?: RequestInit) =>
    globalThis.fetch(input, init),
}));

const day = '2026-12-01';
const file = JSON.stringify({
  timestamp: 1796166000,
  base: 'USD',
  rates: { USD: 1, EUR: 0.861234, JPY: 159.8412, BTC: 0.0000165287 },
});

function reply(body: string, status = 200, headers?: HeadersInit) {
  const fetcher = vi.fn<typeof fetch>(
    async () => new Response(body, { status, headers }),
  );
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

function lookup(base: string, quote: string, appId?: string, date = day) {
  return lookupOpenExchangeRates(
    { base, quote, date },
    { signal: new AbortController().signal, settings: appId ? { appId } : {} },
  );
}

beforeEach(() => {
  resetOpenExchangeRatesState();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-05T12:00:00'));
  vi.stubGlobal('currentDay', '2026-12-05');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Open Exchange Rates lookup', () => {
  it('reads one USD file per day and serves every pair from it', async () => {
    const fetcher = reply(file);
    expect(await lookup('USD', 'BTC', 'key')).toEqual({
      status: 'ok',
      rate: '0.0000165287',
    });
    // EUR budget: BTC per EUR is a cross rate at full precision.
    expect(await lookup('EUR', 'BTC', 'key')).toEqual({
      status: 'ok',
      rate: '0.000019191880488',
    });
    expect(await lookup('JPY', 'USD', 'key')).toEqual({
      status: 'ok',
      rate: '0.006256209287718',
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0][0])).toBe(
      `https://openexchangerates.org/api/historical/${day}.json?app_id=key`,
    );
  });

  it('does not request without an App ID', async () => {
    const fetcher = reply(file);
    expect(await lookup('USD', 'BTC')).toEqual({
      status: 'error',
      code: 'unavailable',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('fails a rejected App ID without settling, and asks again', async () => {
    const fetcher = reply(
      '{"error":true,"status":401,"message":"invalid_app_id"}',
      401,
    );
    expect(await lookup('USD', 'BTC', 'bad')).toEqual({
      status: 'error',
      code: 'unavailable',
    });
    await lookup('USD', 'BTC', 'bad');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('treats not_available as a missing day and an absent code as omitted', async () => {
    reply('{"error":true,"status":400,"message":"not_available"}', 400);
    expect(await lookup('USD', 'BTC', 'key', '1990-01-01')).toEqual({
      status: 'missing',
      reason: 'snapshot-not-found',
    });
    reply(file);
    expect(await lookup('USD', 'KWD', 'key')).toEqual({
      status: 'missing',
      reason: 'quote-omitted',
    });
  });

  it('holds requests until a 429 retry time', async () => {
    const fetcher = reply('{}', 429, { 'retry-after': '60' });
    const retryAt = Date.now() + 60000;
    expect(await lookup('USD', 'BTC', 'key')).toEqual({
      status: 'error',
      code: 'rate-limited',
      retryAt,
    });
    expect(await lookup('USD', 'EUR', 'key')).toMatchObject({
      code: 'rate-limited',
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('treats an observation from an earlier UTC day as missing', async () => {
    // Just after UTC midnight, today's file still holds yesterday's rates.
    reply(
      JSON.stringify({
        timestamp: 1796079600,
        base: 'USD',
        rates: { BTC: 0.0000165287 },
      }),
    );
    expect(await lookup('USD', 'BTC', 'key')).toEqual({
      status: 'missing',
      reason: 'snapshot-not-found',
    });
  });

  it('rejects a file with another base or a zero rate', async () => {
    reply(
      JSON.stringify({
        timestamp: 1796166000,
        base: 'EUR',
        rates: { USD: 1.1 },
      }),
    );
    expect(await lookup('USD', 'EUR', 'key')).toMatchObject({
      code: 'unavailable',
    });
    resetOpenExchangeRatesState();
    reply(
      JSON.stringify({ timestamp: 1796166000, base: 'USD', rates: { EUR: 0 } }),
    );
    expect(await lookup('USD', 'EUR', 'key')).toMatchObject({
      code: 'unavailable',
    });
  });
});
