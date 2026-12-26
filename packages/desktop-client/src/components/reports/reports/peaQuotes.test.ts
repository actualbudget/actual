import { describe, expect, it, vi } from 'vitest';

import {
  buildPeaQuoteUrl,
  fetchPeaQuotes,
  parseYahooChartQuote,
} from './peaQuotes';

// Fictional Yahoo v8 chart payloads for AAA.PA. Sessions are the week
// of Monday 2026-01-05, daily timestamps at the 09:00 Europe/Paris
// open (08:00 UTC in January).
function sessionTime(day: number, hourUtc = 8): number {
  return Date.UTC(2026, 0, day, hourUtc) / 1000;
}

function makePayload({
  meta = {},
  timestamps = [sessionTime(5), sessionTime(6), sessionTime(7)],
  closes = [98, 99, 100],
}: {
  meta?: Record<string, unknown>;
  timestamps?: Array<number | null>;
  closes?: Array<number | null>;
} = {}) {
  return {
    chart: {
      result: [
        {
          meta: {
            currency: 'EUR',
            symbol: 'AAA.PA',
            exchangeTimezoneName: 'Europe/Paris',
            regularMarketPrice: 101,
            regularMarketTime: sessionTime(7, 16),
            chartPreviousClose: 90,
            ...meta,
          },
          timestamp: timestamps,
          indicators: { quote: [{ close: closes }] },
        },
      ],
      error: null,
    },
  };
}

describe('buildPeaQuoteUrl', () => {
  it('builds the chart URL from a base without trailing slash', () => {
    expect(buildPeaQuoteUrl('https://example.com/quotes', 'AAA.PA')).toBe(
      'https://example.com/quotes/chart/AAA.PA?range=5d&interval=1d',
    );
  });

  it('tolerates trailing slashes and encodes the ticker', () => {
    expect(buildPeaQuoteUrl('https://example.com/quotes///', '^AAA')).toBe(
      'https://example.com/quotes/chart/%5EAAA?range=5d&interval=1d',
    );
  });
});

describe('parseYahooChartQuote', () => {
  it('uses regularMarketPrice and the previous series close', () => {
    const result = parseYahooChartQuote(makePayload());
    expect(result.ok).toBe(true);
    expect(result.quote?.price).toBe(101);
    // Previous raw close (99), never chartPreviousClose (90).
    expect(result.quote?.previousClose).toBe(99);
    expect(result.quote?.dayChangePercent).toBeNull();
    expect(result.quote?.timestamp).toBe('2026-01-07T16:00:00.000Z');
  });

  it('derives the previous close from fulldayChange first', () => {
    const result = parseYahooChartQuote(
      makePayload({
        meta: { fulldayChange: 2, regularMarketChangePercent: 5 },
      }),
    );
    expect(result.quote?.previousClose).toBe(99);
    expect(result.quote?.dayChangePercent).toBeNull();
  });

  it('uses regularMarketChangePercent when fulldayChange is absent', () => {
    const result = parseYahooChartQuote(
      makePayload({ meta: { regularMarketChangePercent: 1.5 } }),
    );
    expect(result.quote?.dayChangePercent).toBe(1.5);
    expect(result.quote?.previousClose).toBeNull();
  });

  it('keeps the day change unavailable when the previous close is null', () => {
    // Guardrail: closes [98, null, 100] must not fall back to 98.
    const result = parseYahooChartQuote(
      makePayload({ closes: [98, null, 100] }),
    );
    expect(result.ok).toBe(true);
    expect(result.quote?.price).toBe(101);
    expect(result.quote?.previousClose).toBeNull();
    expect(result.quote?.dayChangePercent).toBeNull();
  });

  it('falls back to the last non-null close when the price is missing', () => {
    const result = parseYahooChartQuote(
      makePayload({
        meta: { regularMarketPrice: null },
        closes: [98, 99, null],
      }),
    );
    expect(result.quote?.price).toBe(99);
    expect(result.quote?.previousClose).toBe(98);
  });

  it('shows the last session on a weekend', () => {
    const result = parseYahooChartQuote(
      makePayload({
        meta: {
          regularMarketPrice: 104,
          regularMarketTime: sessionTime(9, 16),
        },
        timestamps: [sessionTime(7), sessionTime(8), sessionTime(9)],
        closes: [100, 102, 104],
      }),
    );
    expect(result.quote?.price).toBe(104);
    expect(result.quote?.previousClose).toBe(102);
  });

  it('reports a Yahoo error payload', () => {
    const result = parseYahooChartQuote({
      chart: {
        result: null,
        error: { code: 'Not Found', description: 'No data found' },
      },
    });
    expect(result).toEqual({
      ok: false,
      reason: 'yahoo-error',
      detail: 'Not Found',
    });
  });

  it('rejects a non-EUR quote instead of valuing it as euros', () => {
    const result = parseYahooChartQuote(
      makePayload({ meta: { currency: 'USD' } }),
    );
    expect(result).toEqual({
      ok: false,
      reason: 'unsupported-currency',
      detail: 'USD',
    });
  });

  it('rejects invalid shapes and payloads without any price', () => {
    expect(parseYahooChartQuote(null).reason).toBe('invalid-response');
    expect(parseYahooChartQuote({ chart: { result: [] } }).reason).toBe(
      'invalid-response',
    );
    const noPrice = parseYahooChartQuote(
      makePayload({
        meta: { regularMarketPrice: null },
        closes: [null, null, null],
      }),
    );
    expect(noPrice.reason).toBe('no-price');
  });
});

describe('fetchPeaQuotes', () => {
  const securities = [
    { payeeId: 'payee-a', ticker: 'AAA.PA', isin: null },
    { payeeId: 'payee-b', ticker: 'BBB.PA', isin: null },
  ];

  it('fetches every ticker and isolates failures per line', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (url.includes('BBB.PA')) {
        return { ok: false, status: 404 } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => makePayload(),
      } as Response;
    });

    const result = await fetchPeaQuotes(
      securities,
      'https://example.com/quotes',
      { fetchFn: fetchFn as typeof fetch },
    );

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result.quotesByPayeeId['payee-a']?.price).toBe(101);
    expect(result.quotesByPayeeId['payee-b']).toBeUndefined();
    expect(result.failures).toEqual([
      {
        payeeId: 'payee-b',
        ticker: 'BBB.PA',
        reason: 'http-error',
        detail: '404',
      },
    ]);
  });

  it('reports network errors and invalid JSON without throwing', async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      } as unknown as Response);

    const result = await fetchPeaQuotes(
      securities,
      'https://example.com/quotes',
      { fetchFn: fetchFn as typeof fetch },
    );

    expect(result.quotesByPayeeId).toEqual({});
    expect(result.failures.map(failure => failure.reason)).toEqual([
      'network-error',
      'invalid-response',
    ]);
  });
});
