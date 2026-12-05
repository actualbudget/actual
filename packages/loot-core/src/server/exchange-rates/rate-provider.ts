import { fetchQuiet } from '#platform/server/fetch';
import * as monthUtils from '#shared/months';

import type { JsonValue } from './history-codec';

export type { JsonValue };

/**
 * The contract between the rate coordinator and each rate provider, and the
 * request helpers they share. An adapter imports only this module, so it can
 * move to a plugin unchanged.
 */
export type MissingReason = 'snapshot-not-found' | 'quote-omitted';
export type RateLookupResult =
  | { status: 'ok'; rate: string }
  | { status: 'missing'; reason: MissingReason }
  | { status: 'error'; code: 'unavailable' }
  | { status: 'error'; code: 'rate-limited'; retryAt: number };
export type RateRequest = { base: string; quote: string; date: string };
export type RateRangeRequest = {
  base: string;
  quote: string;
  from: string;
  to: string;
};
export type RateRangeLookupResult =
  | { status: 'ok'; rates: Readonly<Record<string, string>> }
  | { status: 'missing'; reason: MissingReason }
  | { status: 'error'; code: 'unavailable' }
  | { status: 'error'; code: 'rate-limited'; retryAt: number };

/**
 * One value a provider reads from this device, such as a key or a server
 * address. Values are stored under the provider's id, so no two providers
 * share a field, and they are never synced.
 */
export type ProviderSetting = {
  name: string;
  /** Skip the provider on a device where this value is empty. */
  required: boolean;
};
/** The provider's own non-empty values, keyed by setting name. */
export type ProviderSettingValues = { readonly [name: string]: string };

export type RateProvider = {
  /** Stored as the `plugin:<id>` source of every fetched row. */
  id: string;
  version: string;
  settings?: readonly ProviderSetting[];
  /** Quote units per one base unit for exactly `date`, never an earlier day. */
  lookup: (
    request: RateRequest,
    options: { signal: AbortSignal; settings: ProviderSettingValues },
  ) => Promise<RateLookupResult>;
  /**
   * Optional multi-day lookup for `[from, to]` (inclusive). Returns a map from
   * `YYYY-MM-DD` to quote units per one base unit for published days in range;
   * omitted days inside `[from, to]` are unpublished.
   */
  lookupRange?: (
    request: RateRangeRequest,
    options: { signal: AbortSignal; settings: ProviderSettingValues },
  ) => Promise<RateRangeLookupResult>;
};

const HEADERLESS_COOLDOWN_MS = 60 * 60 * 1000;
const PRECISION = 10n ** 15n;

export function roundDiv(num: bigint, den: bigint): bigint {
  const quotient = num / den;
  const remainder = num % den;
  const twice = remainder * 2n;
  return twice > den || (twice === den && quotient % 2n !== 0n)
    ? quotient + 1n
    : quotient;
}

export function parseDecimal(text: string) {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(text);
  if (!match) return null;
  const fractional = match[2] ?? '';
  return {
    mantissa: BigInt(match[1] + fractional),
    scale: fractional.length - Number(match[3] ?? 0),
  };
}

/**
 * `numerator / denominator` as stored rate text with 15 decimals, computed
 * from the providers' full decimal digits. Null when it is zero or too long.
 */
export function rateText(
  numerator: number,
  denominator: number = 1,
): string | null {
  const top = parseDecimal(String(numerator));
  const bottom = parseDecimal(String(denominator));
  if (!top || !bottom || bottom.mantissa === 0n) return null;
  const power = 15 - top.scale + bottom.scale;
  const scaled =
    power >= 0
      ? roundDiv(top.mantissa * 10n ** BigInt(power), bottom.mantissa)
      : roundDiv(top.mantissa, bottom.mantissa * 10n ** BigInt(-power));
  if (scaled === 0n || scaled >= 10n ** 27n) return null;
  const whole = scaled / PRECISION;
  const fraction = (scaled % PRECISION)
    .toString()
    .padStart(15, '0')
    .replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/** Delta seconds or an HTTP date; anything else gets the one-hour default. */
export function retryAfterAt(header: string | null, now: number): number {
  const text = header?.trim() ?? '';
  if (/^\d+$/.test(text)) return now + Number(text) * 1000;
  const date = text ? Date.parse(text) : NaN;
  return Number.isFinite(date)
    ? Math.max(now, date)
    : now + HEADERLESS_COOLDOWN_MS;
}

export function isJsonRecord(
  value: JsonValue | undefined,
): value is { [key: string]: JsonValue } {
  return (
    value !== null &&
    value !== undefined &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

export function usableQuote(value: JsonValue | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** A real calendar day, written `YYYY-MM-DD`. */
export function isCalendarDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

/** Well-formed codes and a calendar day no later than the local today. */
export function isValidRequest({ base, quote, date }: RateRequest) {
  return (
    /^[A-Z]{3}$/.test(base) &&
    /^[A-Z]{3}$/.test(quote) &&
    base !== quote &&
    isCalendarDate(date) &&
    date <= monthUtils.currentDay()
  );
}

/** Well-formed codes and a calendar date range no later than local today. */
export function isValidRangeRequest({
  base,
  quote,
  from,
  to,
}: RateRangeRequest) {
  const today = monthUtils.currentDay();
  return (
    /^[A-Z]{3}$/.test(base) &&
    /^[A-Z]{3}$/.test(quote) &&
    base !== quote &&
    isCalendarDate(from) &&
    isCalendarDate(to) &&
    from <= to &&
    to <= today
  );
}

export type JsonReply = {
  status: number;
  headers: Headers;
  /** The parsed body, or undefined when it is not JSON or too large. */
  body: JsonValue | undefined;
};

/**
 * One credential-free GET with a time and size limit. Null on a network
 * failure, a redirect or a timeout; any HTTP status is a reply.
 */
export async function fetchJson(
  url: string,
  { timeoutMs, maxBytes }: { timeoutMs: number; maxBytes: number },
): Promise<JsonReply | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response | undefined;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let fullyRead = false;
  try {
    response = await fetchQuiet(url, {
      signal: controller.signal,
      redirect: 'error',
      credentials: 'omit',
      headers: { accept: 'application/json' },
    });
    const reply = { status: response.status, headers: response.headers };
    const declared = response.headers.get('content-length');
    // No adapter reads a 404, 429 or server-error body, so a slow one cannot
    // hold up the status.
    if (
      !response.body ||
      response.status === 404 ||
      response.status === 429 ||
      response.status >= 500 ||
      (declared !== null && Number(declared) > maxBytes)
    ) {
      return { ...reply, body: undefined };
    }
    reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const next = await reader.read();
      if (next.done) {
        fullyRead = true;
        break;
      }
      size += next.value.byteLength;
      if (size > maxBytes) return { ...reply, body: undefined };
      chunks.push(next.value);
    }
    const bytes = new Uint8Array(size);
    let position = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, position);
      position += chunk.byteLength;
    }
    try {
      const body: JsonValue = JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(bytes),
      );
      return { ...reply, body };
    } catch {
      return { ...reply, body: undefined };
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (!fullyRead) {
      try {
        if (reader) {
          void reader.cancel().catch(() => undefined);
        } else if (response?.body) {
          void response.body.cancel().catch(() => undefined);
        }
      } catch {
        // A body that already failed may refuse cancellation.
      }
    }
    controller.abort();
  }
}
