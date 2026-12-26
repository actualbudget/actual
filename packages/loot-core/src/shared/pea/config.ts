// PEA configuration stored in the budget's synced preferences.
//
// Three string preferences, all optional and unset by default:
// - `pea-account-id`: id of the single PEA account (v1).
// - `pea-securities`: JSON mapping of payees to market identifiers,
//   versioned so the shape can evolve:
//   {"version":1,"securities":[{"payeeId":"...","ticker":"AAA.PA",
//   "isin":"FR0000000000"}]} (`isin` is optional).
// - `pea-quotes-url`: base URL of the quotes proxy, configured by the
//   user and never hard-coded.
//
// This module is pure: parsing, validation and serialisation only, no
// I/O. Invalid configuration is reported with typed error codes and
// never silently repaired or dropped.

export const peaAccountIdPref = 'pea-account-id';
export const peaSecuritiesPref = 'pea-securities';
export const peaQuotesUrlPref = 'pea-quotes-url';

export const PEA_SECURITIES_VERSION = 1;

// One security of the PEA: the Actual payee representing it, plus the
// market identifiers used to fetch quotes.
export type PeaSecurity = {
  payeeId: string;
  // Yahoo-style ticker, normalised to uppercase (e.g. 'AAA.PA').
  ticker: string;
  // ISIN when known, normalised to uppercase; null otherwise.
  isin: string | null;
};

export type PeaConfig = {
  // Id of the PEA account; null when not configured yet.
  accountId: string | null;
  securities: PeaSecurity[];
  // Base URL of the quotes proxy; null when not configured yet.
  quotesUrl: string | null;
};

export type PeaConfigErrorCode =
  | 'invalid-json'
  | 'invalid-shape'
  | 'unsupported-version'
  | 'missing-payee-id'
  | 'missing-ticker'
  | 'invalid-ticker'
  | 'invalid-isin'
  | 'duplicate-payee'
  | 'duplicate-ticker'
  | 'invalid-quotes-url';

export type PeaConfigError = {
  code: PeaConfigErrorCode;
  // The offending value or entry index, when one can be singled out.
  detail?: string;
};

// The `never` fields keep property access valid in this package, which
// compiles with `strict: false` and therefore does not narrow unions
// on a boolean discriminant (same pattern as PeaParseResult).
export type PeaSecuritiesResult =
  | { ok: true; securities: PeaSecurity[]; errors?: never }
  | { ok: false; securities?: never; errors: PeaConfigError[] };

// `config` is always present, best-effort: valid parts are kept even
// when other parts are invalid, so the settings UI can show what is
// configured alongside the errors.
export type PeaConfigResult =
  | { ok: true; config: PeaConfig; errors?: never }
  | { ok: false; config: PeaConfig; errors: PeaConfigError[] };

// Raw preference values, as read from the synced preferences.
export type PeaConfigInput = {
  accountId?: string | null;
  securities?: string | null;
  quotesUrl?: string | null;
};

// Yahoo-style ticker: letters, digits, dots and dashes, with an
// optional leading '^' for indices (e.g. 'AAA.PA', 'BRK-B', '^GSPC').
const TICKER_PATTERN = /^\^?[A-Z0-9]+(?:[.-][A-Z0-9]+)*$/;

// ISIN format: 2-letter country code, 9 alphanumeric characters and a
// numeric check digit. Only the format is validated, not the check
// digit itself.
const ISIN_PATTERN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

export function normalizePeaTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}

export function isValidPeaTicker(ticker: string): boolean {
  return TICKER_PATTERN.test(normalizePeaTicker(ticker));
}

export function isValidPeaIsin(isin: string): boolean {
  return ISIN_PATTERN.test(isin.trim().toUpperCase());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parsePeaSecurities(
  raw: string | null | undefined,
): PeaSecuritiesResult {
  if (raw == null || raw.trim() === '') {
    return { ok: true, securities: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, errors: [{ code: 'invalid-json' }] };
  }

  if (!isRecord(parsed)) {
    return { ok: false, errors: [{ code: 'invalid-shape' }] };
  }
  if (!('version' in parsed)) {
    return {
      ok: false,
      errors: [{ code: 'invalid-shape', detail: 'version' }],
    };
  }
  if (parsed.version !== PEA_SECURITIES_VERSION) {
    return {
      ok: false,
      errors: [{ code: 'unsupported-version', detail: String(parsed.version) }],
    };
  }
  if (!Array.isArray(parsed.securities)) {
    return {
      ok: false,
      errors: [{ code: 'invalid-shape', detail: 'securities' }],
    };
  }

  const errors: PeaConfigError[] = [];
  const securities: PeaSecurity[] = [];
  const seenPayeeIds = new Set<string>();
  const seenTickers = new Set<string>();

  parsed.securities.forEach((entry, index) => {
    const detail = String(index);
    if (!isRecord(entry)) {
      errors.push({ code: 'invalid-shape', detail });
      return;
    }

    const payeeId =
      typeof entry.payeeId === 'string' ? entry.payeeId.trim() : '';
    if (payeeId === '') {
      errors.push({ code: 'missing-payee-id', detail });
    } else if (seenPayeeIds.has(payeeId)) {
      errors.push({ code: 'duplicate-payee', detail: payeeId });
    } else {
      seenPayeeIds.add(payeeId);
    }

    const ticker =
      typeof entry.ticker === 'string' ? normalizePeaTicker(entry.ticker) : '';
    if (ticker === '') {
      errors.push({ code: 'missing-ticker', detail });
    } else if (!TICKER_PATTERN.test(ticker)) {
      errors.push({ code: 'invalid-ticker', detail: ticker });
    } else if (seenTickers.has(ticker)) {
      errors.push({ code: 'duplicate-ticker', detail: ticker });
    } else {
      seenTickers.add(ticker);
    }

    let isin: string | null = null;
    if (entry.isin != null && entry.isin !== '') {
      if (typeof entry.isin !== 'string' || !isValidPeaIsin(entry.isin)) {
        errors.push({
          code: 'invalid-isin',
          detail: typeof entry.isin === 'string' ? entry.isin : detail,
        });
      } else {
        isin = entry.isin.trim().toUpperCase();
      }
    }

    securities.push({ payeeId, ticker, isin });
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, securities };
}

// Serialises with a fixed key order so the stored preference is stable
// across saves. Assumes validated securities (see parsePeaSecurities);
// tickers and ISINs are still normalised to uppercase.
export function serializePeaSecurities(securities: PeaSecurity[]): string {
  return JSON.stringify({
    version: PEA_SECURITIES_VERSION,
    securities: securities.map(security => {
      const entry: { payeeId: string; ticker: string; isin?: string } = {
        payeeId: security.payeeId,
        ticker: normalizePeaTicker(security.ticker),
      };
      if (security.isin != null && security.isin !== '') {
        entry.isin = security.isin.trim().toUpperCase();
      }
      return entry;
    }),
  });
}

function parseQuotesUrl(
  raw: string | null | undefined,
  errors: PeaConfigError[],
): string | null {
  if (raw == null || raw.trim() === '') {
    return null;
  }
  const url = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    errors.push({ code: 'invalid-quotes-url', detail: url });
    return null;
  }
  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    parsed.hostname === ''
  ) {
    errors.push({ code: 'invalid-quotes-url', detail: url });
    return null;
  }
  // Kept as entered (trimmed) rather than URL-normalised, so no
  // trailing slash appears or disappears behind the user's back.
  return url;
}

export function parsePeaConfig(input: PeaConfigInput): PeaConfigResult {
  const errors: PeaConfigError[] = [];

  const accountId =
    input.accountId != null && input.accountId.trim() !== ''
      ? input.accountId.trim()
      : null;

  const securitiesResult = parsePeaSecurities(input.securities);
  let securities: PeaSecurity[] = [];
  if (securitiesResult.ok) {
    securities = securitiesResult.securities;
  } else {
    errors.push(...securitiesResult.errors);
  }

  const quotesUrl = parseQuotesUrl(input.quotesUrl, errors);

  const config: PeaConfig = { accountId, securities, quotesUrl };
  if (errors.length > 0) {
    return { ok: false, config, errors };
  }
  return { ok: true, config };
}

export function findPeaSecurityByPayeeId(
  securities: PeaSecurity[],
  payeeId: string,
): PeaSecurity | null {
  return securities.find(security => security.payeeId === payeeId) ?? null;
}

export function findPeaSecurityByTicker(
  securities: PeaSecurity[],
  ticker: string,
): PeaSecurity | null {
  const normalized = normalizePeaTicker(ticker);
  return securities.find(security => security.ticker === normalized) ?? null;
}
