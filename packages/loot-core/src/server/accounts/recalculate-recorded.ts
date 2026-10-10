import { editEffects } from '#server/budget/edit-effects';
import * as db from '#server/db';
import {
  findOperationRate,
  parseOperationRates,
  resolveRate,
} from '#server/exchange-rates/app';
import type { OperationRate } from '#server/exchange-rates/app';
import { batchMessages } from '#server/sync';
import { effectiveEncoding, pairEncoding } from '#server/sync/coupled-cells';
import {
  liveMappedCategory,
  preflightTransactionWrites,
} from '#server/transactions/foreign-guard';
import type { ForeignEdit } from '#server/transactions/foreign-guard';
import { withUndo } from '#server/undo';
import {
  getDefaultCurrencyCode,
  getRecordedAmountPrecision,
  isMulticurrencyAvailable,
} from '#server/util/currency';
import { roundEven } from '#shared/amount-rescale';
import { isValidDate, nativeToBaseFraction } from '#shared/exchange-rate';
import { foreignSplitBases } from '#shared/foreign-split';

type StoredRow = {
  id: string;
  date: number;
  amount: number;
  transaction_amount: number | null;
  isParent: number;
  isChild: number;
  parent_id: string | null;
  reconciled: number;
  category: string | null;
  transferred_id: string | null;
  transfer_acct: string | null;
  amount_pair: string | null;
};

type Amounts = { amount: number; transaction_amount: number | null };

export type RecalculateRow = {
  id: string;
  date: string;
  isParent: boolean;
  before: Amounts;
  /** Null while the row needs a rate it lacks, or has an error. */
  after: Amounts | null;
  rate: string | null;
  /** A split child valued at its parent's date, which differs from its own. */
  dateDiffers?: true;
  error?: 'amount-out-of-range' | 'split-family-inconsistent';
};

type Rate = Awaited<ReturnType<typeof resolveRate>>;

export type RecalculateRecordedInput = {
  account: string;
  from: string;
  to: string;
  /** Rates entered for this recalculation only; never saved. */
  operationRates?: OperationRate[];
};

const RANGE_ERRORS = new Set([
  'amount-out-of-range',
  'amount-invalid',
  'Rescaled amount exceeds the safe integer range',
  'Amount must be a safe integer',
]);

function toInteger(value: bigint): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new Error('amount-out-of-range');
  return result;
}

const sumBig = (values: number[]) =>
  toInteger(values.reduce((sum, value) => sum + BigInt(value), 0n));

/** Two 53-bit string hashes (cyrb53), enough to tell proposals apart. */
function digest(text: string): string {
  const hash = (seed: number) => {
    let h1 = 0xdeadbeef ^ seed;
    let h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
    h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
    h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0))
      .toString(16)
      .padStart(14, '0');
  };
  return hash(1) + hash(2);
}

const isTransferRow = (row: StoredRow) =>
  row.transferred_id !== null || row.transfer_acct !== null;

/**
 * Computes recalculated budget-currency amounts for live non-transfer
 * transactions in an open foreign account within [from, to], keeping every
 * transaction's native amount unchanged.
 */
export async function previewRecalculateRecordedValues({
  account: accountId,
  from,
  to,
  operationRates: suppliedRates,
}: RecalculateRecordedInput) {
  if (!isValidDate(from) || !isValidDate(to) || from > to) {
    throw new Error('recalculate-date-range-invalid');
  }
  if (!(await isMulticurrencyAvailable())) {
    throw new Error('multicurrency-unavailable');
  }
  const budgetCurrency = await getDefaultCurrencyCode();
  const operationRates = parseOperationRates(suppliedRates, budgetCurrency);
  const bp = getRecordedAmountPrecision();

  const account = await db.first<{
    id: string;
    currency: string | null;
    currency_precision: number | null;
    encoding: string | null;
    closed: number;
  }>(
    'SELECT id, currency, currency_precision, encoding, closed FROM accounts WHERE id = ? AND tombstone = 0',
    [accountId],
  );
  if (!account) throw new Error('account-not-found');
  if (account.closed) throw new Error('account-closed');
  if (!account.currency || account.currency_precision === null) {
    throw new Error('account-not-foreign');
  }

  const currency = account.currency;
  const precision = account.currency_precision;
  const fromInt = db.toDateRepr(from);
  const toInt = db.toDateRepr(to);
  const inRange = (dateInt: number) => dateInt >= fromInt && dateInt <= toInt;

  const stored = await db.all<StoredRow>(
    `SELECT t.id, t.date, t.amount, t.transaction_amount, t.isParent, t.isChild,
       t.parent_id, t.reconciled, t.category, t.transferred_id, t.amount_pair,
       p.transfer_acct
       FROM transactions t
       LEFT JOIN payees p ON p.id = t.description
       WHERE t.acct = ? AND t.tombstone = 0
       ORDER BY t.id`,
    [accountId],
  );

  // Refuse while rows from another device in a previous currency are pending.
  const currentStamp = effectiveEncoding(
    account.encoding,
    account.currency,
    account.currency_precision,
  );
  if (
    stored.some(row => {
      const stamp = pairEncoding(row.amount_pair);
      return stamp !== undefined && stamp !== currentStamp;
    })
  ) {
    throw new Error('correction-stale-rows-pending');
  }

  const liveParents = new Set(stored.filter(r => r.isParent).map(r => r.id));
  const childrenOf = new Map<string, StoredRow[]>();
  for (const row of stored) {
    if (row.isChild && row.parent_id && liveParents.has(row.parent_id)) {
      const list = childrenOf.get(row.parent_id) ?? [];
      list.push(row);
      childrenOf.set(row.parent_id, list);
    }
  }
  const inLiveFamily = (row: StoredRow) =>
    liveParents.has(row.id) ||
    (!!row.isChild && !!row.parent_id && liveParents.has(row.parent_id));

  const rates = new Map<string, Rate>();
  const rateAt = async (date: string) => {
    if (!rates.has(date)) {
      rates.set(
        date,
        await resolveRate({
          baseCurrency: budgetCurrency,
          quoteCurrency: currency,
          date,
          explicitRate: findOperationRate(operationRates, currency, date),
        }),
      );
    }
    const rate = rates.get(date)!;
    return rate.status === 'resolved' ? rate.rate : null;
  };

  const results = new Map<string, RecalculateRow>();
  const included: StoredRow[] = [];
  const missing = new Set<string>();
  let skippedTransfers = 0;

  const base = (row: StoredRow): RecalculateRow => ({
    id: row.id,
    date: db.fromDateRepr(row.date),
    isParent: !!row.isParent,
    before: { amount: row.amount, transaction_amount: row.transaction_amount },
    after: null,
    rate: null,
  });

  async function single(row: StoredRow) {
    if (!inRange(row.date)) return;
    if (isTransferRow(row)) {
      skippedTransfers += 1;
      return;
    }
    included.push(row);
    const result = base(row);
    const rate = await rateAt(result.date);
    result.rate = rate;
    if (rate) {
      const native = row.transaction_amount ?? 0;
      const baseExact = nativeToBaseFraction(native, precision, bp, rate);
      result.after = {
        amount: toInteger(
          roundEven(baseExact.numerator, baseExact.denominator),
        ),
        transaction_amount: row.transaction_amount,
      };
    } else {
      missing.add(result.date);
    }
    results.set(row.id, result);
  }

  async function family(parent: StoredRow, children: StoredRow[]) {
    if (children.length === 0) return single(parent);
    if (!inRange(parent.date)) return;
    if (isTransferRow(parent) || children.some(isTransferRow)) {
      skippedTransfers += 1;
      return;
    }
    included.push(parent, ...children);
    const parentResult = base(parent);
    const childResults = children.map(child => {
      const result = base(child);
      if (result.date !== parentResult.date) result.dateDiffers = true;
      return result;
    });
    const members = [parentResult, ...childResults];
    const record = () => {
      for (const result of members) results.set(result.id, result);
      if (!parentResult.after && !parentResult.error) {
        missing.add(parentResult.date);
      }
    };
    const consistent =
      sumBig(children.map(c => c.amount)) === parent.amount &&
      sumBig(children.map(c => c.transaction_amount ?? 0)) ===
        (parent.transaction_amount ?? 0);
    if (!consistent) {
      for (const result of members) result.error = 'split-family-inconsistent';
      return record();
    }
    const rate = await rateAt(parentResult.date);
    for (const result of members) result.rate = rate;
    if (rate) {
      const parentNative = parent.transaction_amount ?? 0;
      const natives = children.map(c => ({
        id: c.id,
        native: c.transaction_amount ?? 0,
      }));
      if (parentNative !== 0) {
        const parentBaseExact = nativeToBaseFraction(
          parentNative,
          precision,
          bp,
          rate,
        );
        const parentBase = toInteger(
          roundEven(parentBaseExact.numerator, parentBaseExact.denominator),
        );
        const childBases = foreignSplitBases(parentBase, natives).map(
          b => b.amount,
        );
        parentResult.after = {
          amount: parentBase,
          transaction_amount: parent.transaction_amount,
        };
        childResults.forEach((result, i) => {
          result.after = {
            amount: childBases[i],
            transaction_amount: children[i].transaction_amount,
          };
        });
      } else {
        const childBases = foreignSplitBases(0, natives, {
          rate,
          nativePrecision: precision,
          basePrecision: bp,
        }).map(b => b.amount);
        parentResult.after = {
          amount: 0,
          transaction_amount: parent.transaction_amount,
        };
        childResults.forEach((result, i) => {
          result.after = {
            amount: childBases[i],
            transaction_amount: children[i].transaction_amount,
          };
        });
      }
    }
    record();
  }

  for (const row of stored) {
    try {
      if (liveParents.has(row.id)) {
        await family(row, childrenOf.get(row.id) ?? []);
      } else if (!inLiveFamily(row)) {
        await single(row);
      }
    } catch (error) {
      if (!(error instanceof Error) || !RANGE_ERRORS.has(error.message)) {
        throw error;
      }
      const members = liveParents.has(row.id)
        ? [row, ...(childrenOf.get(row.id) ?? [])]
        : [row];
      for (const member of members) {
        results.set(member.id, {
          ...base(member),
          error: 'amount-out-of-range',
        });
      }
    }
  }

  const rows = included.map(row => results.get(row.id)!);
  const missingRates = [...missing].sort();
  const missingRateQuotes = missingRates.map(date => ({ date, currency }));

  const effects =
    missingRates.length === 0 && rows.every(r => !r.error)
      ? await editEffects({
          rows: await Promise.all(
            included.map(async row => {
              const result = results.get(row.id)!;
              const category = await liveMappedCategory(row.category);
              const side = (amount: number) => ({
                account: accountId,
                amount,
                category,
                date: result.date,
                isParent: !!row.isParent,
                transferAccount: null,
              });
              return {
                before: side(result.before.amount),
                after: side(result.after!.amount),
              };
            }),
          ),
        })
      : [];

  const changes = (r: RecalculateRow) =>
    !!r.after && r.after.amount !== r.before.amount;
  const reconciled = included.filter(
    row => row.reconciled && changes(results.get(row.id)!),
  ).length;

  const mapped = await Promise.all(
    included.map(row => liveMappedCategory(row.category)),
  );
  const fingerprint = digest(
    JSON.stringify({
      account: accountId,
      from,
      to,
      currency,
      precision,
      budget: { currency: budgetCurrency, precision: bp },
      skippedTransfers,
      rows: included.map((row, i) => [
        row.id,
        row.amount,
        row.transaction_amount,
        row.date,
        row.isParent,
        row.isChild,
        row.parent_id,
        row.reconciled,
        row.transferred_id,
        row.transfer_acct,
        mapped[i],
      ]),
      operationRates: operationRates
        .map(item => [item.quoteCurrency, item.date, item.rate])
        .sort((a, b) => a.join('|').localeCompare(b.join('|'))),
      rates: [...rates.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, rate]) =>
          rate.status === 'resolved'
            ? [date, rate.rate, rate.kind, rate.source, rate.timestamp]
            : [date, null],
        ),
      effects,
    }),
  );

  return {
    rows,
    currency,
    missingRates,
    missingRateQuotes,
    effects,
    reconciled,
    skippedTransfers,
    changed: rows.filter(changes).length,
    fingerprint,
  };
}

/**
 * Applies a previewed date-range recalculation atomically inside one undoable
 * batch, leaving native amounts and transfers unchanged.
 */
export async function recalculateRecordedValues({
  fingerprint,
  ...input
}: RecalculateRecordedInput & { fingerprint: string }) {
  let proposal;
  try {
    proposal = await previewRecalculateRecordedValues(input);
  } catch (error) {
    if (error instanceof Error) return { status: 'stale' as const };
    throw error;
  }
  if (proposal.fingerprint !== fingerprint) return { status: 'stale' as const };
  const failed = proposal.rows.find(r => r.error);
  if (failed) throw new Error(failed.error);
  if (proposal.missingRates.length > 0) {
    return { status: 'rates-missing' as const, dates: proposal.missingRates };
  }
  const changed = proposal.rows.filter(
    r => r.after!.amount !== r.before.amount,
  );
  if (changed.length === 0) {
    return { status: 'ok' as const, changed: 0 };
  }
  const foreignEdits = new Map<string, ForeignEdit>(
    changed.map(r => [
      r.id,
      {
        action: 'update',
        expected: {
          account: input.account,
          amount: r.before.amount,
          transaction_amount: r.before.transaction_amount,
          date: r.date,
        },
        final: {
          account: input.account,
          amount: r.after!.amount,
          transaction_amount: r.after!.transaction_amount,
        },
      },
    ]),
  );
  const updates = changed.map(r => ({
    id: r.id,
    amount: r.after!.amount,
    transaction_amount: r.after!.transaction_amount,
  }));

  await withUndo(async () => {
    await batchMessages(async () => {
      await preflightTransactionWrites({ updated: updates }, { foreignEdits });
      for (const update of updates) {
        await db.updateTransaction(update, { foreignEdits });
      }
    });
  });

  return { status: 'ok' as const, changed: changed.length };
}
