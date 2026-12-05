import {
  fetchJson,
  isJsonRecord,
  isValidRequest,
  rateText,
  retryAfterAt,
  usableQuote,
} from './rate-provider';
import type {
  JsonValue,
  ProviderSettingValues,
  RateLookupResult,
  RateRequest,
} from './rate-provider';

export const OPEN_EXCHANGE_RATES = {
  id: 'open-exchange-rates',
  version: '1.0.0',
  /** The plan's App ID; the provider is skipped on a device without one. */
  settings: [{ name: 'appId', required: true }],
} as const;

const ORIGIN = 'https://openexchangerates.org/api';
const MAX_BYTES = 65536;
const ATTEMPT_MS = 5000;
const CACHED_DAYS = 64;

type DayFile =
  | { kind: 'ok'; rates: { [code: string]: JsonValue } }
  | { kind: 'not-found' }
  | { kind: 'limited'; retryAt: number }
  | { kind: 'fail' };

let eligibleAt = 0;
// One request returns every currency for a day, and plans count requests,
// so a day's file serves every pair. Keyed by app id and date.
const days = new Map<string, Promise<DayFile>>();

export function resetOpenExchangeRatesState() {
  eligibleAt = 0;
  days.clear();
}

async function readDay(appId: string, date: string): Promise<DayFile> {
  const reply = await fetchJson(
    `${ORIGIN}/historical/${date}.json?app_id=${encodeURIComponent(appId)}`,
    { timeoutMs: ATTEMPT_MS, maxBytes: MAX_BYTES },
  );
  if (!reply) return { kind: 'fail' };
  if (reply.status === 429) {
    eligibleAt = retryAfterAt(reply.headers.get('retry-after'), Date.now());
    return { kind: 'limited', retryAt: eligibleAt };
  }
  // 400 not_available: the date is outside the published history.
  if (
    reply.status === 400 &&
    isJsonRecord(reply.body) &&
    reply.body.message === 'not_available'
  ) {
    return { kind: 'not-found' };
  }
  // A rejected or missing app id (401, 403) fails without settling the day.
  const body = reply.body;
  if (
    reply.status !== 200 ||
    !isJsonRecord(body) ||
    body.base !== 'USD' ||
    !isJsonRecord(body.rates) ||
    typeof body.timestamp !== 'number' ||
    !Number.isFinite(new Date(body.timestamp * 1000).getTime())
  ) {
    return { kind: 'fail' };
  }
  // Today's file holds the latest observation, which just after UTC midnight
  // is still yesterday's: only an observation from the asked day counts.
  const observed = new Date(body.timestamp * 1000).toISOString().slice(0, 10);
  if (observed < date) return { kind: 'not-found' };
  if (observed > date) return { kind: 'fail' };
  return { kind: 'ok', rates: body.rates };
}

function getDay(appId: string, date: string): Promise<DayFile> {
  const key = `${appId}|${date}`;
  let work = days.get(key);
  if (!work) {
    work = readDay(appId, date);
    days.set(key, work);
    // Keep successful files; forget failures at once so they are asked again.
    void work.then(result => {
      if (result.kind !== 'ok' && days.get(key) === work) days.delete(key);
    });
    if (days.size > CACHED_DAYS) {
      days.delete(days.keys().next().value ?? key);
    }
  }
  return work;
}

const unavailable = (): RateLookupResult => ({
  status: 'error',
  code: 'unavailable',
});

/**
 * Quote-per-base rate for one day. Plans without base selection return USD
 * rates, so every pair is a cross rate divided at full response precision.
 */
export async function lookupOpenExchangeRates(
  { base, quote, date }: RateRequest,
  {
    signal,
    settings,
  }: { signal: AbortSignal; settings: ProviderSettingValues },
): Promise<RateLookupResult> {
  const appId = settings.appId;
  if (!appId || !isValidRequest({ base, quote, date }) || signal.aborted) {
    return unavailable();
  }
  if (eligibleAt > Date.now()) {
    return { status: 'error', code: 'rate-limited', retryAt: eligibleAt };
  }
  const day = await getDay(appId, date);
  if (signal.aborted || day.kind === 'fail') return unavailable();
  if (day.kind === 'limited') {
    return { status: 'error', code: 'rate-limited', retryAt: day.retryAt };
  }
  if (day.kind === 'not-found') {
    return { status: 'missing', reason: 'snapshot-not-found' };
  }
  const perUsd = (code: string) => (code === 'USD' ? 1 : day.rates[code]);
  const quoteRate = perUsd(quote);
  const baseRate = perUsd(base);
  if (quoteRate === undefined || baseRate === undefined) {
    return { status: 'missing', reason: 'quote-omitted' };
  }
  if (!usableQuote(quoteRate) || !usableQuote(baseRate)) return unavailable();
  const rate = rateText(quoteRate, baseRate);
  return rate ? { status: 'ok', rate } : unavailable();
}
