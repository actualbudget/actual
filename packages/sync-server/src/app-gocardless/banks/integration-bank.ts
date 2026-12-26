import * as d from 'date-fns';

import {
  amountToInteger,
  isEpochPlaceholderDate,
  printIban,
  sortByBookingDateOrValueDate,
} from '#app-gocardless/utils';
import { formatPayeeName } from '#util/payee-name';

import type { IBank } from './bank.interface';

// A placeholder date is no date: fall through to the next field.
const usableDate = (date?: string): string | undefined =>
  date && !isEpochPlaceholderDate(date) ? date : undefined;

const SORTED_BALANCE_TYPE_LIST = [
  'closingBooked',
  'expected',
  'forwardAvailable',
  'interimAvailable',
  'interimBooked',
  'nonInvoiced',
  'openingBooked',
];

export default {
  institutionIds: ['IntegrationBank'],

  normalizeAccount(account) {
    return {
      account_id: account.id,
      institution: account.institution,
      mask: (account?.iban || '0000').slice(-4),
      iban: account?.iban || null,
      name: [
        account.name ?? account.displayName ?? account.product,
        printIban(account),
        account.currency,
      ]
        .filter(Boolean)
        .join(' '),
      official_name: account.product ?? `integration-${account.institution_id}`,
      type: 'checking',
    };
  },

  normalizeTransaction(transaction, _booked, editedTransaction?) {
    const trans = editedTransaction ?? transaction;

    const date =
      usableDate(trans.date) ||
      usableDate(transaction.bookingDate) ||
      usableDate(transaction.bookingDateTime) ||
      usableDate(transaction.valueDate) ||
      usableDate(transaction.valueDateTime);

    // If we couldn't find a valid date field we filter out this transaction
    // and hope that we will import it again once the bank has processed the
    // transaction further.
    if (!date) {
      return null;
    }

    const notes =
      trans.notes ??
      trans.remittanceInformationUnstructured ??
      trans.remittanceInformationUnstructuredArray?.join(' ') ??
      '';

    transaction.remittanceInformationUnstructuredArrayString =
      transaction.remittanceInformationUnstructuredArray?.join(',');
    transaction.remittanceInformationStructuredArrayString =
      transaction.remittanceInformationStructuredArray?.join(',');

    const normalizedDate = d.format(d.parseISO(date), 'yyyy-MM-dd');

    return {
      ...transaction,
      // The date field can be mapped to bookingDate, so don't pass the
      // placeholder on.
      ...(isEpochPlaceholderDate(transaction.bookingDate) && {
        bookingDate: normalizedDate,
      }),
      payeeName: trans.payeeName ?? formatPayeeName(trans),
      date: normalizedDate,
      notes,
    };
  },

  sortTransactions(transactions = []) {
    return sortByBookingDateOrValueDate(transactions);
  },

  calculateStartingBalance(sortedTransactions = [], balances = []) {
    const currentBalance = balances
      .filter(item => SORTED_BALANCE_TYPE_LIST.includes(item.balanceType))
      .sort(
        (a, b) =>
          SORTED_BALANCE_TYPE_LIST.indexOf(a.balanceType) -
          SORTED_BALANCE_TYPE_LIST.indexOf(b.balanceType),
      )[0];
    return sortedTransactions.reduce(
      (total, trans) => {
        return total - amountToInteger(trans.transactionAmount.amount);
      },
      amountToInteger(currentBalance?.balanceAmount.amount || 0),
    );
  },
} satisfies IBank;
