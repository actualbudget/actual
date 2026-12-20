import { cleanRemittanceArray } from '#app-enablebanking/services/enablebanking-service';

import type { IEnableBankingBank } from './bank.interface';

const EPOCH_PLACEHOLDER_DATE = '1970-01-01';

function usableDate(date?: string | null): string | undefined {
  if (!date || date === EPOCH_PLACEHOLDER_DATE) {
    return undefined;
  }
  return date;
}

const IntegrationBank: IEnableBankingBank = {
  matches() {
    return true;
  },

  getFallbackBalance(balances) {
    return balances[0];
  },

  normalizeTransaction(tx, editedTransaction) {
    const effectiveTx = editedTransaction
      ? { ...tx, ...editedTransaction }
      : tx;
    const transactionId =
      effectiveTx.entry_reference || effectiveTx.transaction_id || '';
    const bookingDate =
      usableDate(effectiveTx.booking_date) ||
      usableDate(effectiveTx.value_date) ||
      usableDate(effectiveTx.transaction_date) ||
      '';
    const valueDate = effectiveTx.value_date;

    let payeeName = '';
    // With a known direction, the other party is the account holder.
    if (effectiveTx.credit_debit_indicator === 'CRDT') {
      payeeName = effectiveTx.debtor?.name || '';
    } else if (effectiveTx.credit_debit_indicator === 'DBIT') {
      payeeName = effectiveTx.creditor?.name || '';
    } else {
      payeeName = effectiveTx.creditor?.name || effectiveTx.debtor?.name || '';
    }

    const cleanedAll = effectiveTx.remittance_information
      ? cleanRemittanceArray(effectiveTx.remittance_information)
      : [];
    if (!payeeName) {
      payeeName = cleanedAll[0] || '';
    }
    const remittanceInformationUnstructured =
      cleanedAll.length > 0 ? cleanedAll.join(' ') : undefined;

    // Normalize amount based on credit/debit indicator.
    // When indicator is present, strip existing sign and apply the correct one.
    // When absent, preserve the original sign from the bank.
    const trimmedAmount = effectiveTx.transaction_amount.amount.trim();
    let signedAmount: string;
    if (effectiveTx.credit_debit_indicator === 'DBIT') {
      signedAmount = '-' + trimmedAmount.replace(/^[+-]/, '');
    } else if (effectiveTx.credit_debit_indicator === 'CRDT') {
      signedAmount = trimmedAmount.replace(/^[+-]/, '');
    } else {
      signedAmount = trimmedAmount;
    }

    return {
      ...effectiveTx,
      transactionId,
      date: bookingDate,
      bookingDate,
      valueDate,
      transactionAmount: {
        amount: signedAmount,
        currency: effectiveTx.transaction_amount.currency,
      },
      payeeName,
      notes: remittanceInformationUnstructured,
      remittanceInformationUnstructured,
      // Holds and scheduled payments have not moved any money yet.
      booked: !['PDNG', 'HOLD', 'SCHD'].includes(effectiveTx.status ?? ''),
      // Shared shape, so an opening balance can come from the oldest row.
      ...(effectiveTx.balance_after_transaction && {
        balanceAfterTransaction: {
          balanceType: 'interimBooked',
          balanceAmount: { ...effectiveTx.balance_after_transaction },
        },
      }),
    };
  },
};

export default IntegrationBank;
