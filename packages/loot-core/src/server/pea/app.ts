import { createApp } from '#server/app';
import * as db from '#server/db';
import { computePeaSummary } from '#shared/pea/calculations';
import {
  parsePeaConfig,
  peaAccountIdPref,
  peaQuotesUrlPref,
  peaSecuritiesPref,
} from '#shared/pea/config';
import type { PeaConfig, PeaConfigError } from '#shared/pea/config';
import type { PeaQuote, PeaSummary } from '#shared/pea/types';

// Read-only PEA handler: it reads the configuration from the synced
// preferences, loads the transactions of the configured account and
// returns the computed summary. Quotes are provided by the caller;
// fetching them from the quotes proxy is a client concern for now, so
// this handler never touches the network and never writes anything.

export type PeaGetSummaryInput = {
  // Market quotes keyed by payee id, when the caller has them.
  quotes?: Record<string, PeaQuote>;
};

export type PeaAccountInfo = {
  id: string;
  name: string;
  offbudget: boolean;
  closed: boolean;
};

export type PeaSummaryResponse = {
  // True when a PEA account id is configured in the preferences. The
  // account is never guessed from its name.
  configured: boolean;
  // True when an account id is configured but the account does not
  // exist anymore, is deleted or is closed.
  accountMissing: boolean;
  account: PeaAccountInfo | null;
  // Parsed configuration, best-effort: valid parts are kept even when
  // other parts are invalid.
  config: PeaConfig;
  configErrors: PeaConfigError[];
  // Null when not configured or when the account is missing.
  summary: PeaSummary | null;
};

export type PeaHandlers = {
  'pea-get-summary': typeof getPeaSummary;
};

export const app = createApp<PeaHandlers>();
app.method('pea-get-summary', getPeaSummary);

async function getPeaSummary(
  input: PeaGetSummaryInput = {},
): Promise<PeaSummaryResponse> {
  const prefs = await db.all<Pick<db.DbPreference, 'id' | 'value'>>(
    'SELECT id, value FROM preferences WHERE id IN (?, ?, ?)',
    [peaAccountIdPref, peaSecuritiesPref, peaQuotesUrlPref],
  );
  const prefById = new Map(prefs.map(pref => [pref.id, pref.value]));

  const parsed = parsePeaConfig({
    accountId: prefById.get(peaAccountIdPref),
    securities: prefById.get(peaSecuritiesPref),
    quotesUrl: prefById.get(peaQuotesUrlPref),
  });
  const config = parsed.config;
  const configErrors = parsed.ok ? [] : parsed.errors;

  if (!config.accountId) {
    return {
      configured: false,
      accountMissing: false,
      account: null,
      config,
      configErrors,
      summary: null,
    };
  }

  const account = await db.getAccount(config.accountId);
  if (!account || account.tombstone) {
    return {
      configured: true,
      accountMissing: true,
      account: null,
      config,
      configErrors,
      summary: null,
    };
  }

  const accountInfo: PeaAccountInfo = {
    id: account.id,
    name: account.name,
    offbudget: !!account.offbudget,
    closed: !!account.closed,
  };

  if (account.closed) {
    return {
      configured: true,
      accountMissing: true,
      account: accountInfo,
      config,
      configErrors,
      summary: null,
    };
  }

  const rows = await db.getTransactions(config.accountId);

  // Split transactions: PEA operations are plain transactions, so the
  // parent row (which carries the total amount) is kept and child rows
  // are excluded to avoid counting amounts twice. If operation tags
  // were put on child rows only, the parent surfaces as malformed in
  // the summary instead of being silently miscomputed.
  const transactions = rows
    .filter(row => !row.tombstone && !row.is_child)
    .sort((a, b) => {
      if (a.date !== b.date) {
        return a.date < b.date ? -1 : 1;
      }
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    })
    .map(row => ({
      id: row.id,
      date: row.date,
      amount: row.amount,
      payeeId: row.payee ?? null,
      notes: row.notes ?? null,
    }));

  return {
    configured: true,
    accountMissing: false,
    account: accountInfo,
    config,
    configErrors,
    summary: computePeaSummary(transactions, input.quotes ?? {}),
  };
}
