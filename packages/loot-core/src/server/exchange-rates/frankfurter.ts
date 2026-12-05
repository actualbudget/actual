import {
  fetchJson,
  isCalendarDate,
  isJsonRecord,
  isValidRequest,
  rateText,
  retryAfterAt,
  usableQuote,
} from './rate-provider';
import type {
  ProviderSettingValues,
  RateLookupResult,
  RateRequest,
} from './rate-provider';

export const FRANKFURTER = {
  id: 'frankfurter',
  version: '2.0.0',
  /** An optional self-hosted server; the public API when empty. */
  settings: [{ name: 'serverUrl', required: false }],
} as const;

const PUBLIC_SERVER = 'https://api.frankfurter.dev';
const MAX_BYTES = 16384;
const ATTEMPT_MS = 5000;

// A 429 pauses only the server that sent it.
const eligibleAt = new Map<string, number>();

export function resetFrankfurterState() {
  eligibleAt.clear();
}

/** A self-hosted server's http(s) URL, or the public API when unset. */
function serverUrl(setting: string | undefined): string | null {
  if (!setting) return PUBLIC_SERVER;
  try {
    const url = new URL(setting);
    if (!/^https?:$/.test(url.protocol) || url.search || url.hash) return null;
    // origin and path only, so a bare trailing ? or # cannot swallow the endpoint
    return (url.origin + url.pathname).replace(/\/+$/, '');
  } catch {
    return null;
  }
}

const unavailable = (): { status: 'error'; code: 'unavailable' } => ({
  status: 'error',
  code: 'unavailable',
});

type Answer =
  | { status: 'ok'; value: number }
  | Exclude<RateLookupResult, { status: 'ok' }>;

/** One v2 rate for exactly `date`; an earlier answered date is missing. */
async function ask(
  server: string,
  base: string,
  quote: string,
  date: string,
): Promise<Answer> {
  const waitUntil = eligibleAt.get(server) ?? 0;
  if (waitUntil > Date.now()) {
    return { status: 'error', code: 'rate-limited', retryAt: waitUntil };
  }
  const reply = await fetchJson(
    `${server}/v2/rates?base=${base}&quotes=${quote}&date=${date}`,
    { timeoutMs: ATTEMPT_MS, maxBytes: MAX_BYTES },
  );
  if (!reply) return unavailable();
  if (reply.status === 429) {
    const retryAt = retryAfterAt(reply.headers.get('retry-after'), Date.now());
    eligibleAt.set(server, retryAt);
    return { status: 'error', code: 'rate-limited', retryAt };
  }
  // v2 rejects a currency it does not cover with 422.
  if (reply.status === 422) {
    return { status: 'missing', reason: 'quote-omitted' };
  }
  if (reply.status === 404) {
    return { status: 'missing', reason: 'snapshot-not-found' };
  }
  if (reply.status !== 200 || !Array.isArray(reply.body)) {
    return unavailable();
  }
  const row = reply.body.find(
    item => isJsonRecord(item) && item.base === base && item.quote === quote,
  );
  // A holiday or a day before coverage answers nothing or an earlier date.
  if (!isJsonRecord(row)) {
    return { status: 'missing', reason: 'snapshot-not-found' };
  }
  if (
    typeof row.date !== 'string' ||
    !isCalendarDate(row.date) ||
    row.date > date
  ) {
    return unavailable();
  }
  if (row.date !== date) {
    return { status: 'missing', reason: 'snapshot-not-found' };
  }
  return usableQuote(row.rate)
    ? { status: 'ok', value: row.rate }
    : unavailable();
}

/**
 * Quote-per-base rate from the Frankfurter v2 blend for exactly `date`.
 * v2 keeps five significant digits below 1 and up to six above it, so a
 * direct rate below 1 is asked again inverted and divided at full precision.
 */
export async function lookupFrankfurter(
  { base, quote, date }: RateRequest,
  {
    signal,
    settings,
  }: { signal: AbortSignal; settings: ProviderSettingValues },
): Promise<RateLookupResult> {
  const server = serverUrl(settings.serverUrl);
  if (!server || !isValidRequest({ base, quote, date }) || signal.aborted) {
    return unavailable();
  }
  const direct = await ask(server, base, quote, date);
  if (signal.aborted) return unavailable();
  if (direct.status !== 'ok') return direct;
  let rate: string | null = null;
  if (direct.value < 1) {
    const inverse = await ask(server, quote, base, date);
    if (signal.aborted) return unavailable();
    // Wait for the precise inverse rather than saving the coarse direct rate.
    if (inverse.status === 'error' && inverse.code === 'rate-limited') {
      return inverse;
    }
    if (inverse.status === 'ok' && inverse.value >= 1) {
      rate = rateText(1, inverse.value);
    }
  }
  rate ??= rateText(direct.value);
  return rate ? { status: 'ok', rate } : unavailable();
}
