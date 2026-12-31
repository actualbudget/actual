import { createHash } from 'node:crypto';

import createDebug from 'debug';
import { fetch } from 'undici';
import type { RequestInit, Response } from 'undici';

import { BankFactory } from '#app-enablebanking/bank-factory';
import type { EnableBankingAspsp as BankIdentity } from '#app-enablebanking/banks/bank.interface';
import {
  EnableBankingError,
  handleEnableBankingError,
} from '#app-enablebanking/utils/errors';
import { getJWT } from '#app-enablebanking/utils/jwt';
import { SecretName, secretsService } from '#services/secrets-service';

const debugSensitive = createDebug('actual-sensitive:enable-banking');

const debug = createDebug('actual:enable-banking:service');

const BASE_URL = 'https://api.enablebanking.com';

// --- Type definitions ---

export type EnableBankingTransaction = {
  entry_reference?: string;
  transaction_id?: string;
  transaction_amount: { currency: string; amount: string };
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
  credit_debit_indicator?: 'CRDT' | 'DBIT';
  status?: 'BOOK' | 'CNCL' | 'HOLD' | 'OTHR' | 'PDNG' | 'RJCT' | 'SCHD';
  booking_date?: string;
  value_date?: string;
  transaction_date?: string;
  bank_transaction_code?: {
    description?: string | null;
    code?: string | null;
    sub_code?: string | null;
  } | null;
  remittance_information?: string[];
};

type EnableBankingBalance = {
  balance_amount: { currency: string; amount: string };
  balance_type: string;
  reference_date?: string;
};

export type EnableBankingSessionAccount = {
  account_id?: { iban?: string };
  account_servicer?: { bic_fi?: string; name?: string };
  name?: string;
  currency?: string;
  uid: string;
};

export type EnableBankingSession = {
  session_id: string;
  accounts: EnableBankingSessionAccount[];
  aspsp?: { name?: string; country?: string };
};

type EnableBankingAspsp = {
  name: string;
  country: string;
  [key: string]: unknown;
};

type EnableBankingAuthResponse = {
  url: string;
  authorization_id: string;
};

type PsuType = 'personal' | 'business';

export type BankSyncTransaction = EnableBankingTransaction & {
  transactionId: string;
  date: string;
  bookingDate: string;
  valueDate?: string;
  transactionAmount: { amount: string; currency: string };
  payeeName: string;
  notes?: string;
  remittanceInformationUnstructured?: string;
  booked: boolean;
};

export type BankSyncBalance = {
  balanceAmount: { amount: number; currency: string };
  balanceType: string;
  referenceDate?: string;
};

type NormalizedAccount = {
  account_id: string;
  name: string;
  institution: string;
  currency?: string;
  iban?: string;
};

// --- PSU headers ---

export type PsuHeaders = {
  'Psu-Ip-Address'?: string;
  'Psu-User-Agent'?: string;
};

// --- Helper functions ---

function getCredentials(): { applicationId: string; secretKey: string } {
  const applicationId = secretsService.get(
    SecretName.enablebanking_applicationId,
  );
  const secretKey = secretsService.get(SecretName.enablebanking_secretKey);

  if (!applicationId || !secretKey) {
    throw new EnableBankingError(
      'INVALID_INPUT',
      'NOT_CONFIGURED',
      'Enable Banking is not configured',
    );
  }

  return { applicationId, secretKey };
}

function getAuthorizationHeader(): string {
  const { applicationId, secretKey } = getCredentials();
  const token = getJWT(applicationId, secretKey);
  return `Bearer ${token}`;
}

const REQUEST_TIMEOUT_MS = 30_000; // 30 seconds

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  authHeaderOverride?: string,
  psuHeaders?: PsuHeaders,
): Promise<T> {
  const url = `${BASE_URL}${path}`;
  debug('%s request', method);
  debugSensitive('%s %s', method, url);

  const headers: Record<string, string> = {
    Authorization: authHeaderOverride ?? getAuthorizationHeader(),
    'Content-Type': 'application/json',
  };

  // Forward PSU headers to signal the end-user is online.
  // This exempts the request from background data-fetch rate limits
  // that many ASPSPs enforce (e.g. 4 requests/day).
  if (psuHeaders) {
    for (const [key, value] of Object.entries(psuHeaders)) {
      if (value) {
        headers[key] = value;
      }
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const options: RequestInit = { method, headers, signal: controller.signal };
  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new EnableBankingError(
        'TIMED_OUT',
        'TIMED_OUT',
        'Request timed out',
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let responseBody: unknown;
    try {
      responseBody = await response.json();
    } catch {
      responseBody = await response.text().catch(() => 'unknown');
    }
    throw handleEnableBankingError(response.status, responseBody);
  }

  // eslint-disable-next-line typescript-eslint/no-unsafe-type-assertion -- generic API wrapper, type is validated by caller
  return (await response.json()) as T;
}

// --- Normalization functions ---

// SEPA / ISO 20022 structured remittance prefixes (e.g. `EREF+invoice-42`).
// They are metadata for clearing systems, not user-facing text, so we strip
// them from the front of each remittance line. The list is an allowlist of
// known prefixes rather than a catch-all `[A-Z]{3,}\+` so we don't accidentally
// strip merchant tokens like `BMW+` or `USB+` that legitimately start a
// description.
const SEPA_PREFIX_RE =
  /^(?:EREF|KREF|MREF|CRED|DBTR|CDTR|SVWZ|SVCL|PURP|RTRN|REJT|REFE|SDVA|INDA|NTAV|ULTC|ULTD|ULTB|ABWA|ABWE|IBAN|BIC|COAM|OAMT|REMI|SQTP|ROC)\+/;

function stripSepaPrefix(s: string): string {
  return s.replace(SEPA_PREFIX_RE, '').trim();
}

export function cleanRemittanceArray(arr: string[]): string[] {
  return arr.map(stripSepaPrefix).filter(Boolean);
}

// Some banks send neither `entry_reference` nor `transaction_id`. Without an
// id Actual can only recognise a transaction by amount and date, so a deleted
// one is imported again on every sync. Derive an id from the transaction's own
// content instead.
//
// Only raw bank fields go into it, so changes to our own payee/notes
// normalization never change the id. `status` is left out, and the booking
// date is used last: it only appears once a transaction is booked, so hashing
// it whenever it exists would give every pending transaction a new id on
// booking. The date of the transaction itself and the value date are there
// while pending and normally stay the same. A bank that changes them on
// booking still gives a new id then, like banks that change their own ids on
// booking; the booked entry is matched to the pending one by amount and date
// instead.
//
// Two identical postings on one day are genuinely separate (two tolls, two
// tickets), so repeats of the same content within one response get a counter
// suffix. Nothing the bank sends tells them apart, so only their number
// matters: if one of them stops being returned, the rest are renumbered and
// the last transaction in Actual is the one left without a match, exactly as
// if that had been the one to go.
function deriveTransactionId(
  tx: EnableBankingTransaction,
  derivedIdCounts: Map<string, number>,
): string {
  const content = JSON.stringify([
    tx.transaction_date || tx.value_date || tx.booking_date || '',
    tx.transaction_amount.amount,
    tx.transaction_amount.currency,
    tx.credit_debit_indicator ?? '',
    tx.creditor?.name ?? '',
    tx.debtor?.name ?? '',
    tx.remittance_information ?? [],
  ]);
  const base = `derived-${createHash('sha256').update(content).digest('hex').slice(0, 32)}`;

  const count = derivedIdCounts.get(base) ?? 0;
  derivedIdCounts.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

// Normalizes one response, in the bank's order, and derives the ids the bank
// did not send (see `deriveTransactionId`). Booked postings are numbered
// before pending ones, and postings Actual cannot import are left without an
// id so they never take a number.
export function normalizeTransactions(
  transactions: EnableBankingTransaction[],
  aspsp?: { name?: string | null; country?: string | null },
  options: NormalizeTransactionOptions = {},
): BankSyncTransaction[] {
  const normalized = transactions.map(tx =>
    normalizeTransaction(tx, aspsp, options),
  );
  const derivedIdCounts = new Map<string, number>();

  for (const isBooked of [true, false]) {
    normalized.forEach((tx, index) => {
      if (
        !tx.transactionId &&
        tx.booked === isBooked &&
        isImportableTransaction(tx)
      ) {
        // Derive the id from the transaction as the bank sent it, so it does
        // not change with the swapCreditDebit option.
        tx.transactionId = deriveTransactionId(
          transactions[index],
          derivedIdCounts,
        );
      }
    });
  }

  return normalized;
}

export type NormalizeTransactionOptions = {
  // Some banks report credit/debit the wrong way round (e.g. card purchases
  // as CRDT). When set, CRDT and DBIT are swapped before the sign and the
  // counterparty are derived, so amount, indicator and payee stay coherent.
  swapCreditDebit?: boolean;
};

function swapIndicator(
  indicator: EnableBankingTransaction['credit_debit_indicator'],
): EnableBankingTransaction['credit_debit_indicator'] {
  if (indicator === 'CRDT') return 'DBIT';
  if (indicator === 'DBIT') return 'CRDT';
  return indicator;
}

export function normalizeTransaction(
  rawTx: EnableBankingTransaction,
  aspsp?: { name?: string | null; country?: string | null },
  { swapCreditDebit = false }: NormalizeTransactionOptions = {},
): BankSyncTransaction {
  // Swap before the bank adapter runs, so every adapter sees the same
  // direction for the sign and the counterparty.
  const tx = swapCreditDebit
    ? {
        ...rawTx,
        credit_debit_indicator: swapIndicator(rawTx.credit_debit_indicator),
      }
    : rawTx;
  const bank = BankFactory(aspsp);
  return bank.normalizeTransaction(tx);
}

const IMPORTABLE_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Actual's client imports a transaction by inserting it into a local SQLite
// database: the `date` column is a required integer derived from an ISO date,
// and the amount must be numeric. A record with an empty / non-ISO date or a
// non-numeric amount makes that insert throw, which aborts the whole account
// sync. Enable Banking occasionally returns such records — e.g. a pending
// transaction with no booking/value/transaction date — so callers skip them
// instead of failing the entire import.
export function isImportableTransaction(tx: BankSyncTransaction): boolean {
  // Trim and reject empty amounts explicitly: Number('') is 0 (finite), so an
  // empty/whitespace amount would otherwise slip through as a zero transaction.
  const amount = tx.transactionAmount.amount.trim();
  return (
    IMPORTABLE_DATE_REGEX.test(tx.date) &&
    amount !== '' &&
    Number.isFinite(Number(amount))
  );
}

export function normalizeBalance(
  bal: EnableBankingBalance,
  { swapCreditDebit = false }: NormalizeTransactionOptions = {},
): BankSyncBalance {
  const rounded = Math.round(parseFloat(bal.balance_amount.amount) * 100);
  // Reverse the balance with the transactions, so the opening balance the
  // client derives from both stays consistent. Zero is left alone to avoid a
  // negative zero, and an unreadable amount stays NaN (sent to the client as null).
  const amount = swapCreditDebit && rounded !== 0 ? -rounded : rounded;
  return {
    balanceAmount: {
      amount,
      currency: bal.balance_amount.currency,
    },
    balanceType: bal.balance_type,
    referenceDate: bal.reference_date,
  };
}

// Preserve the available-balance preference, but do not use an opening balance
// when the bank also reports a more recent booked balance.
export function getPreferredBalance(
  balances: BankSyncBalance[],
  aspsp?: BankIdentity,
): BankSyncBalance | undefined {
  const availableBalance = balances.find(b => b.balanceType === 'CLAV');
  if (availableBalance) {
    return availableBalance;
  }

  const bookedBalances = balances
    .filter(b => b.balanceType === 'CLBD' || b.balanceType === 'ITBD')
    .sort((a, b) => {
      const dateOrder = (b.referenceDate ?? '').localeCompare(
        a.referenceDate ?? '',
      );
      if (dateOrder !== 0) {
        return dateOrder;
      }
      // An interim balance can include bookings after the closing balance.
      return (
        Number(b.balanceType === 'ITBD') - Number(a.balanceType === 'ITBD')
      );
    });

  return bookedBalances[0] ?? BankFactory(aspsp).getFallbackBalance(balances);
}

export function normalizeAccount(
  account: EnableBankingSessionAccount,
  aspsp?: { name?: string },
): NormalizedAccount {
  return {
    account_id: account.uid,
    name: account.name || account.account_id?.iban || account.uid,
    institution: aspsp?.name || account.account_servicer?.name || 'Unknown',
    currency: account.currency,
    iban: account.account_id?.iban,
  };
}

// --- Service ---

export const enableBankingService = {
  isConfigured(): boolean {
    const applicationId = secretsService.get(
      SecretName.enablebanking_applicationId,
    );
    const secretKey = secretsService.get(SecretName.enablebanking_secretKey);
    return !!(applicationId && secretKey);
  },

  async validateCredentials(
    applicationId: string,
    secretKey: string,
  ): Promise<unknown> {
    const token = getJWT(applicationId, secretKey);
    return request<unknown>(
      'GET',
      '/application',
      undefined,
      `Bearer ${token}`,
    );
  },

  async getApplication(): Promise<unknown> {
    return request<unknown>('GET', '/application');
  },

  async getAspsps(country?: string): Promise<EnableBankingAspsp[]> {
    const query = country ? `?country=${encodeURIComponent(country)}` : '';
    return request<EnableBankingAspsp[]>('GET', `/aspsps${query}`);
  },

  async startAuth(
    aspsp: { name: string; country: string },
    redirectUrl: string,
    state: string,
    maxConsentValidity?: number,
    psuType: PsuType = 'personal',
    psuHeaders?: PsuHeaders,
  ): Promise<EnableBankingAuthResponse> {
    const DEFAULT_CONSENT_DAYS = 90;
    const defaultMs = DEFAULT_CONSENT_DAYS * 24 * 60 * 60 * 1000;

    // Respect the ASPSP's maximum_consent_validity (in seconds) if provided,
    // capping at our default of 90 days.
    const consentMs =
      maxConsentValidity !== undefined && maxConsentValidity > 0
        ? Math.min(maxConsentValidity * 1000, defaultMs)
        : defaultMs;

    const validUntil = new Date(Date.now() + consentMs);

    return request<EnableBankingAuthResponse>(
      'POST',
      '/auth',
      {
        aspsp: { name: aspsp.name, country: aspsp.country },
        redirect_url: redirectUrl,
        state,
        access: {
          valid_until: validUntil.toISOString(),
          balances: true,
          transactions: true,
          transactions_extended_history:
            BankFactory(aspsp).transactionsExtendedHistory,
        },
        psu_type: psuType,
      },
      undefined,
      psuHeaders,
    );
  },

  async createSession(code: string): Promise<EnableBankingSession> {
    return request<EnableBankingSession>('POST', '/sessions', { code });
  },

  async getSession(sessionId: string): Promise<EnableBankingSession> {
    return request<EnableBankingSession>(
      'GET',
      `/sessions/${encodeURIComponent(sessionId)}`,
    );
  },

  async getBalances(
    accountUid: string,
    psuHeaders?: PsuHeaders,
  ): Promise<{ balances: EnableBankingBalance[] }> {
    return request<{ balances: EnableBankingBalance[] }>(
      'GET',
      `/accounts/${encodeURIComponent(accountUid)}/balances`,
      undefined,
      undefined,
      psuHeaders,
    );
  },

  async getTransactions(
    accountUid: string,
    dateFrom: string,
    dateTo: string,
    continuationKey?: string,
    psuHeaders?: PsuHeaders,
    {
      bookedOnly = false,
      longestPeriod = false,
    }: { bookedOnly?: boolean; longestPeriod?: boolean } = {},
  ): Promise<{
    transactions: EnableBankingTransaction[];
    continuation_key?: string;
  }> {
    let path = `/accounts/${encodeURIComponent(accountUid)}/transactions?date_from=${encodeURIComponent(dateFrom)}&date_to=${encodeURIComponent(dateTo)}`;
    // Some banks do not flag pending transactions, so filtering at the bank
    // is the only way to keep those out.
    if (bookedOnly) {
      path += '&transaction_status=BOOK';
    }
    // Returns whatever part of the period the bank allows instead of failing
    // with WRONG_TRANSACTIONS_PERIOD.
    if (longestPeriod) {
      path += '&strategy=longest';
    }
    if (continuationKey) {
      path += `&continuation_key=${encodeURIComponent(continuationKey)}`;
    }
    return request<{
      transactions: EnableBankingTransaction[];
      continuation_key?: string;
    }>('GET', path, undefined, undefined, psuHeaders);
  },

  async getAllTransactions(
    accountUid: string,
    dateFrom: string,
    dateTo: string,
    psuHeaders?: PsuHeaders,
    options: { bookedOnly?: boolean } = {},
  ): Promise<EnableBankingTransaction[]> {
    try {
      return await fetchTransactionPages(
        accountUid,
        dateFrom,
        dateTo,
        psuHeaders,
        options,
      );
    } catch (error) {
      // Many banks only serve the last 90 days once the login is over an hour
      // old, and where exactly that limit falls differs per bank. Asking for a
      // day too many must not fail the whole sync.
      if (
        !(error instanceof EnableBankingError) ||
        error.error_code !== 'WRONG_TRANSACTIONS_PERIOD'
      ) {
        throw error;
      }
      return fetchTransactionPages(accountUid, dateFrom, dateTo, psuHeaders, {
        ...options,
        longestPeriod: true,
      });
    }
  },
};

async function fetchTransactionPages(
  accountUid: string,
  dateFrom: string,
  dateTo: string,
  psuHeaders: PsuHeaders | undefined,
  options: { bookedOnly?: boolean; longestPeriod?: boolean },
): Promise<EnableBankingTransaction[]> {
  const allTransactions: EnableBankingTransaction[] = [];
  let continuationKey: string | undefined;
  const maxIterations = 100;
  let iteration = 0;

  do {
    const result = await enableBankingService.getTransactions(
      accountUid,
      dateFrom,
      dateTo,
      continuationKey,
      psuHeaders,
      options,
    );

    if (
      result.continuation_key &&
      result.continuation_key === continuationKey
    ) {
      break;
    }

    allTransactions.push(...result.transactions);
    continuationKey = result.continuation_key;
    iteration++;
  } while (continuationKey && iteration < maxIterations);

  return allTransactions;
}
