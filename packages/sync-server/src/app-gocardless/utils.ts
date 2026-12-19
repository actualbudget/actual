import type { Transaction } from './gocardless-node.types';

export const printIban = (account: { iban?: string | null }): string => {
  if (account.iban) {
    return '(XXX ' + account.iban.slice(-4) + ')';
  } else {
    return '';
  }
};

const compareDates = (
  a: string | number | Date | undefined,
  b: string | number | Date | undefined,
): number => {
  if (a == null && b == null) {
    return 0;
  } else if (a == null) {
    return 1;
  } else if (b == null) {
    return -1;
  }

  return +new Date(a) - +new Date(b);
};

const compareFunctions: ((a: Transaction, b: Transaction) => number)[] = [
  (a, b) => compareDates(a.bookingDate, b.bookingDate),
  (a, b) => compareDates(a.bookingDateTime, b.bookingDateTime),
  (a, b) => compareDates(a.valueDate, b.valueDate),
  (a, b) => compareDates(a.valueDateTime, b.valueDateTime),
];

export const sortByBookingDateOrValueDate = <T extends Transaction>(
  transactions: T[] = [],
): T[] =>
  transactions.sort((a, b) => {
    for (const sortFunction of compareFunctions) {
      const result = sortFunction(b, a);
      if (result !== 0) {
        return result;
      }
    }
    return 0;
  });

export const amountToInteger = (n: string | number): number =>
  Math.round(Number(n) * 100);

// Some banks send 1970-01-01 (the Unix epoch) as a placeholder booking date.
const EPOCH_PLACEHOLDER_DATE = '1970-01-01';

export const isEpochPlaceholderDate = (date?: string): boolean =>
  date?.startsWith(EPOCH_PLACEHOLDER_DATE) ?? false;

const hasEpochBookingDate = (transaction: Transaction): boolean =>
  isEpochPlaceholderDate(transaction.bookingDate) ||
  isEpochPlaceholderDate(transaction.bookingDateTime);

const entryKey = (transaction: Transaction): string | undefined =>
  transaction.entryReference
    ? JSON.stringify([
        transaction.entryReference,
        transaction.transactionAmount.amount,
        transaction.transactionAmount.currency,
        transaction.valueDate,
      ])
    : undefined;

// Some banks (e.g. Crédit Agricole) send a booked transaction twice: once with
// its booking date and once with the placeholder and a different
// internalTransactionId. Drop the placeholder copy when the same entry is also
// present with a real booking date, so it is not imported a second time.
export const removeEpochDatedCopies = <T extends Transaction>(
  transactions: T[],
): T[] => {
  const realEntries = new Set(
    transactions.filter(t => !hasEpochBookingDate(t)).map(entryKey),
  );
  return transactions.filter(t => {
    if (!hasEpochBookingDate(t)) {
      return true;
    }
    const key = entryKey(t);
    return key === undefined || !realEntries.has(key);
  });
};
