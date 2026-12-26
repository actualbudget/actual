import type { PeaSecurity } from '@actual-app/core/shared/pea/config';
import type { PeaQuote } from '@actual-app/core/shared/pea/types';

// Quotes fetching for the PEA card, through the user-configured quotes
// proxy. The proxy mirrors the Yahoo Finance v8 chart API:
//   GET {base}/chart/{ticker}?range=5d&interval=1d
// Only tickers are sent to the proxy, never quantities or amounts. The
// base URL comes from the pea-quotes-url preference and is never
// hard-coded.
//
// Price and day-change rules (from the Grist tracking this replaces):
// - price is meta.regularMarketPrice, else the last non-null close of
//   the daily series;
// - the day change comes first from the source itself:
//   meta.fulldayChange (absolute change, previous close derived as
//   price - fulldayChange), else meta.regularMarketChangePercent;
// - only then does it fall back to the previous entry of the daily
//   series, aligned on timestamps. Guardrail: when that previous raw
//   close is null or missing, the day change is unavailable. It is
//   never derived from an older non-null close: that is the bug that
//   once displayed a +336 day contribution instead of -16 for ETFs
//   whose series contains null closes;
// - meta.chartPreviousClose is never used (it is the close before the
//   requested range, not yesterday's close) and neither is
//   meta.previousClose (observed stale);
// - a quote in a currency other than EUR is rejected rather than
//   silently valued as euros; there is no conversion in v1.

export type PeaQuoteFailureReason =
  | 'http-error'
  | 'network-error'
  | 'timeout'
  | 'invalid-response'
  | 'yahoo-error'
  | 'no-price'
  | 'unsupported-currency';

export type PeaQuoteFailure = {
  payeeId: string;
  ticker: string;
  reason: PeaQuoteFailureReason;
  detail: string | null;
};

export type PeaQuotesResult = {
  quotesByPayeeId: Record<string, PeaQuote>;
  failures: PeaQuoteFailure[];
  // ISO timestamp of the fetch round.
  fetchedAt: string;
};

// The `never` fields keep property access valid under `strict: false`,
// which does not narrow unions on a boolean discriminant (same pattern
// as the shared PEA modules).
export type PeaQuoteParseResult =
  | { ok: true; quote: PeaQuote; reason?: never; detail?: never }
  | {
      ok: false;
      quote?: never;
      reason: PeaQuoteFailureReason;
      detail: string | null;
    };

const QUOTE_SOURCE = 'Yahoo Finance';
const DEFAULT_TIMEOUT_MS = 10_000;

export function buildPeaQuoteUrl(baseUrl: string, ticker: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  return `${base}/chart/${encodeURIComponent(ticker)}?range=5d&interval=1d`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function positiveNumber(value: unknown): number | null {
  const number = finiteNumber(value);
  return number != null && number > 0 ? number : null;
}

// Calendar date (YYYY-MM-DD) of an epoch-seconds timestamp in the
// exchange timezone, so daily series entries can be aligned with the
// regular market time. Falls back to UTC when the timezone is missing
// or unknown.
function exchangeDate(epochSeconds: number, timeZone: string | null): string {
  const date = new Date(epochSeconds * 1000);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone ?? 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const part = (type: string) =>
      parts.find(entry => entry.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function parseYahooChartQuote(
  payload: unknown,
  now: Date = new Date(),
): PeaQuoteParseResult {
  if (!isRecord(payload) || !isRecord(payload.chart)) {
    return { ok: false, reason: 'invalid-response', detail: null };
  }
  const chart = payload.chart;

  if (chart.error != null) {
    const detail =
      isRecord(chart.error) && typeof chart.error.code === 'string'
        ? chart.error.code
        : null;
    return { ok: false, reason: 'yahoo-error', detail };
  }

  const result = Array.isArray(chart.result) ? chart.result[0] : null;
  if (!isRecord(result) || !isRecord(result.meta)) {
    return { ok: false, reason: 'invalid-response', detail: null };
  }
  const meta = result.meta;

  if (typeof meta.currency === 'string' && meta.currency !== '') {
    if (meta.currency.toUpperCase() !== 'EUR') {
      return {
        ok: false,
        reason: 'unsupported-currency',
        detail: meta.currency.toUpperCase(),
      };
    }
  }

  const timestamps = Array.isArray(result.timestamp)
    ? result.timestamp.map(value => finiteNumber(value))
    : [];
  const indicators = isRecord(result.indicators) ? result.indicators : null;
  const quoteSeries =
    indicators && Array.isArray(indicators.quote) ? indicators.quote[0] : null;
  const closes =
    isRecord(quoteSeries) && Array.isArray(quoteSeries.close)
      ? quoteSeries.close.map(value => positiveNumber(value))
      : [];

  // Session entry: the series entry on the same exchange calendar day
  // as the regular market time (on a weekend that is the last trading
  // day), else the last entry of the series.
  const regularMarketTime = positiveNumber(meta.regularMarketTime);
  const timeZone =
    typeof meta.exchangeTimezoneName === 'string'
      ? meta.exchangeTimezoneName
      : null;
  let sessionIndex = timestamps.length - 1;
  if (regularMarketTime != null && timestamps.length > 0) {
    const sessionDate = exchangeDate(regularMarketTime, timeZone);
    for (let index = timestamps.length - 1; index >= 0; index--) {
      const timestamp = timestamps[index];
      if (
        timestamp != null &&
        exchangeDate(timestamp, timeZone) === sessionDate
      ) {
        sessionIndex = index;
        break;
      }
    }
  }

  let price = positiveNumber(meta.regularMarketPrice);
  if (price == null) {
    for (let index = closes.length - 1; index >= 0; index--) {
      if (closes[index] != null) {
        price = closes[index];
        // The price is that session's close, so the previous close is
        // the entry before it, not the entry before today.
        sessionIndex = index;
        break;
      }
    }
  }
  if (price == null) {
    return { ok: false, reason: 'no-price', detail: null };
  }

  let previousClose: number | null = null;
  let dayChangePercent: number | null = null;
  const fulldayChange = finiteNumber(meta.fulldayChange);
  const regularMarketChangePercent = finiteNumber(
    meta.regularMarketChangePercent,
  );
  if (fulldayChange != null && price - fulldayChange > 0) {
    previousClose = price - fulldayChange;
  } else if (
    regularMarketChangePercent != null &&
    regularMarketChangePercent > -100
  ) {
    dayChangePercent = regularMarketChangePercent;
  } else if (sessionIndex > 0) {
    // Guardrail: only the raw previous entry counts. A null there
    // means no day change, never a walk back to an older close.
    previousClose = closes[sessionIndex - 1] ?? null;
  }

  const sessionTimestamp =
    sessionIndex >= 0 ? (timestamps[sessionIndex] ?? null) : null;
  const quoteTime = regularMarketTime ?? sessionTimestamp;
  const timestamp =
    quoteTime != null
      ? new Date(quoteTime * 1000).toISOString()
      : now.toISOString();

  return {
    ok: true,
    quote: {
      price,
      previousClose,
      dayChangePercent,
      source: QUOTE_SOURCE,
      timestamp,
    },
  };
}

type FetchPeaQuotesOptions = {
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  now?: () => Date;
};

// Fetches one quote per configured security, in parallel. A failing
// ticker yields a failure entry and no quote for that line; it never
// fails the whole round and never invents a price.
export async function fetchPeaQuotes(
  securities: PeaSecurity[],
  quotesUrl: string,
  options: FetchPeaQuotesOptions = {},
): Promise<PeaQuotesResult> {
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const now = options.now ?? (() => new Date());

  const outcomes = await Promise.all(
    securities.map(async security => {
      const failure = (
        reason: PeaQuoteFailureReason,
        detail: string | null,
      ): { failure: PeaQuoteFailure } => ({
        failure: {
          payeeId: security.payeeId,
          ticker: security.ticker,
          reason,
          detail,
        },
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchFn(
          buildPeaQuoteUrl(quotesUrl, security.ticker),
          {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          },
        );
        if (!response.ok) {
          return failure('http-error', String(response.status));
        }
        let payload: unknown;
        try {
          payload = await response.json();
        } catch {
          return failure('invalid-response', null);
        }
        const parsed = parseYahooChartQuote(payload, now());
        if (!parsed.ok) {
          return failure(parsed.reason, parsed.detail);
        }
        return { payeeId: security.payeeId, quote: parsed.quote };
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
          return failure('timeout', null);
        }
        return failure('network-error', null);
      } finally {
        clearTimeout(timer);
      }
    }),
  );

  const quotesByPayeeId: Record<string, PeaQuote> = {};
  const failures: PeaQuoteFailure[] = [];
  for (const outcome of outcomes) {
    if ('failure' in outcome) {
      failures.push(outcome.failure);
    } else {
      quotesByPayeeId[outcome.payeeId] = outcome.quote;
    }
  }
  return { quotesByPayeeId, failures, fetchedAt: now().toISOString() };
}
