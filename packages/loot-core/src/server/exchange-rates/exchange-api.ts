import {
  fetchJson,
  isJsonRecord,
  isValidRequest,
  rateText,
  retryAfterAt,
  usableQuote,
} from './rate-provider';
import type { JsonValue, RateLookupResult, RateRequest } from './rate-provider';

export const EXCHANGE_API = {
  id: 'exchange-api',
  version: '1.0.0',
} as const;

type Rates = { [key: string]: JsonValue };
type FileResult =
  | { kind: 'ok'; rates: Rates }
  | { kind: 'not-found' }
  | { kind: 'limited'; retryAt: number }
  | { kind: 'fail' };

const MAX_BYTES = 262144;
const ATTEMPT_MS = 3500;
const MIRRORS = [
  (date: string, code: string) =>
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/${code}.json`,
  (date: string, code: string) =>
    `https://${date}.currency-api.pages.dev/v1/currencies/${code}.json`,
];

// Each mirror's server-imposed limit holds until this instant, whatever the other mirror does.
const eligibleAt = MIRRORS.map(() => 0);
const sharedFiles = new Map<string, Promise<FileResult>>();

export function resetExchangeApiState() {
  eligibleAt.fill(0);
  sharedFiles.clear();
}

async function attempt(
  url: string,
  code: string,
  date: string,
): Promise<FileResult> {
  const reply = await fetchJson(url, {
    timeoutMs: ATTEMPT_MS,
    maxBytes: MAX_BYTES,
  });
  if (!reply) return { kind: 'fail' };
  if (reply.status === 429) {
    return {
      kind: 'limited',
      retryAt: retryAfterAt(reply.headers.get('retry-after'), Date.now()),
    };
  }
  if (reply.status === 404) return { kind: 'not-found' };
  const parsed = reply.body;
  if (
    reply.status !== 200 ||
    !isJsonRecord(parsed) ||
    parsed.date !== date ||
    !isJsonRecord(parsed[code])
  ) {
    return { kind: 'fail' };
  }
  return { kind: 'ok', rates: parsed[code] };
}

/** One base-currency snapshot, tried on each eligible mirror in order. */
async function readFile(code: string, date: string): Promise<FileResult> {
  let notFound = 0;
  let failed = false;
  for (const [index, mirror] of MIRRORS.entries()) {
    if (eligibleAt[index] > Date.now()) continue;
    const result = await attempt(mirror(date, code), code, date);
    if (result.kind === 'ok') return result;
    if (result.kind === 'limited') eligibleAt[index] = result.retryAt;
    else if (result.kind === 'not-found') notFound++;
    else failed = true;
  }
  if (notFound === MIRRORS.length) return { kind: 'not-found' };
  if (failed) return { kind: 'fail' };
  const waiting = eligibleAt.filter(at => at > Date.now());
  // A mirror limited now, with the rest missing the file, is still worth retrying.
  return waiting.length > 0
    ? { kind: 'limited', retryAt: Math.min(...waiting) }
    : { kind: 'fail' };
}

// Simultaneous lookups against one host/date/base file share one read; each caller
// still races its own signal. ponytail: an abandoned shared read runs to its 3.5 s
// attempt timeout instead of cancelling early.
function getFile(code: string, date: string, signal: AbortSignal) {
  const key = `${code}|${date}`;
  let work = sharedFiles.get(key);
  if (!work) {
    const read = readFile(code, date).finally(() => {
      if (sharedFiles.get(key) === read) sharedFiles.delete(key);
    });
    work = read;
    sharedFiles.set(key, work);
  }
  return new Promise<FileResult>(resolve => {
    const abort = () => resolve({ kind: 'fail' });
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    void work.then(result => {
      signal.removeEventListener('abort', abort);
      resolve(result);
    });
  });
}

const unavailable = (): RateLookupResult => ({
  status: 'error',
  code: 'unavailable',
});

/** Quote-per-base rate for one calendar date, read directly from the public mirrors. */
export async function lookupExchangeApi(
  { base, quote, date }: RateRequest,
  { signal }: { signal: AbortSignal },
): Promise<RateLookupResult> {
  try {
    if (!isValidRequest({ base, quote, date }) || signal.aborted) {
      return unavailable();
    }
    const direct = await getFile(base.toLowerCase(), date, signal);
    if (signal.aborted || direct.kind === 'fail') return unavailable();
    if (direct.kind === 'limited') {
      return { status: 'error', code: 'rate-limited', retryAt: direct.retryAt };
    }
    if (direct.kind === 'not-found') {
      return { status: 'missing', reason: 'snapshot-not-found' };
    }
    const value = direct.rates[quote.toLowerCase()];
    if (value === undefined) {
      return { status: 'missing', reason: 'quote-omitted' };
    }
    if (!usableQuote(value)) return unavailable();
    let rate = value >= 1 ? rateText(value) : null;
    if (value < 1) {
      const reciprocal = await getFile(quote.toLowerCase(), date, signal);
      if (signal.aborted) return unavailable();
      // Wait for the precise inverse rather than saving the coarse direct rate.
      if (reciprocal.kind === 'limited') {
        return {
          status: 'error',
          code: 'rate-limited',
          retryAt: reciprocal.retryAt,
        };
      }
      const inverse =
        reciprocal.kind === 'ok'
          ? reciprocal.rates[base.toLowerCase()]
          : undefined;
      rate = usableQuote(inverse) && inverse >= 1 ? rateText(1, inverse) : null;
      rate ??= rateText(value);
    }
    return rate ? { status: 'ok', rate } : unavailable();
  } catch {
    return unavailable();
  }
}
