import type {
  BankSyncTransaction,
  EnableBankingTransaction,
} from '#app-enablebanking/services/enablebanking-service';
import { formatPayeeIban } from '#util/payee-name';
import { title } from '#util/title/index';

import type { IEnableBankingBank } from './bank.interface';
import IntegrationBank, { usableDate } from './integration-bank';

// Booked:  PIRKUMS 424242******4242 28.10.2024 22.99 EUR (111111) MERCHANT
// Pending: PIRKUMS 424242******4242 28.10.24 13:37 22.99 EUR (111111) MERCHANT
// Credit card purchases can follow a prefix such as
// "Bez procentiem līdz 11.01.2027; ", and purchases in another currency add
// the exchange rate and fee before the code in brackets.
const CARD_PURCHASE_RE =
  /\bPIRKUMS\s+[\d*]+\s+(\d{2})\.(\d{2})\.(\d{4}|\d{2})(?:\s+\d{2}:\d{2})?\s+[\d.,]+\s+[A-Z]{3}\b.*?\s\(\w+\)\s+(.+)$/;

export function parseSwedbankCardPurchase(
  text: string,
): { merchant: string; purchaseDate?: string } | null {
  const match = text.match(CARD_PURCHASE_RE);
  if (!match) {
    return null;
  }

  const [, day, month, year, merchant] = match;
  const fullYear = year.length === 2 ? `20${year}` : year;
  const purchaseDate = `${fullYear}-${month}-${day}`;
  // Date.UTC rolls impossible dates such as 31.02 over into the next month.
  const parsed = new Date(
    Date.UTC(Number(fullYear), Number(month) - 1, Number(day)),
  );
  const isRealDate = parsed.toISOString().slice(0, 10) === purchaseDate;

  return {
    merchant: merchant.trim(),
    purchaseDate: isRealDate ? purchaseDate : undefined,
  };
}

function hasCounterpartyName(tx: EnableBankingTransaction): boolean {
  if (tx.credit_debit_indicator === 'CRDT') {
    return Boolean(tx.debtor?.name);
  }
  if (tx.credit_debit_indicator === 'DBIT') {
    return Boolean(tx.creditor?.name);
  }
  return Boolean(tx.creditor?.name || tx.debtor?.name);
}

function getTransferPayee(tx: EnableBankingTransaction): string | null {
  const isIncoming = tx.credit_debit_indicator === 'CRDT';
  const party = isIncoming ? tx.debtor : tx.creditor;
  const partyAccount = isIncoming ? tx.debtor_account : tx.creditor_account;
  const ownAccount = isIncoming ? tx.creditor_account : tx.debtor_account;

  // `matches` also accepts Swedbank without a country, so the account holder's
  // IBAN has to confirm that this is a Latvian account.
  if (
    !tx.credit_debit_indicator ||
    !party?.name ||
    party.organisation_id ||
    !partyAccount?.iban ||
    !ownAccount?.iban?.startsWith('LV')
  ) {
    return null;
  }

  return `${title(party.name)} ${formatPayeeIban(partyAccount.iban)}`;
}

const SwedbankLatvia: IEnableBankingBank = {
  ...IntegrationBank,

  matches(aspsp) {
    // Sync may send only the bank name after the session cache expires. The
    // name is shared by all Swedbank countries, but the changes below only act
    // on Latvian card purchase text and Latvian accounts.
    return (
      aspsp?.name?.trim().toUpperCase() === 'SWEDBANK' &&
      (!aspsp.country || aspsp.country.toUpperCase() === 'LV')
    );
  },

  normalizeTransaction(
    tx: EnableBankingTransaction,
    editedTransaction?: Partial<EnableBankingTransaction>,
  ): BankSyncTransaction {
    const effectiveTx = editedTransaction
      ? { ...tx, ...editedTransaction }
      : tx;
    const normalized = IntegrationBank.normalizeTransaction(
      tx,
      editedTransaction,
    );

    const transferPayee = getTransferPayee(effectiveTx);
    if (transferPayee) {
      normalized.payeeName = transferPayee;
      return normalized;
    }

    if (hasCounterpartyName(effectiveTx) || !normalized.notes) {
      return normalized;
    }

    const purchase = parseSwedbankCardPurchase(normalized.notes);
    if (!purchase) {
      return normalized;
    }

    normalized.payeeName = purchase.merchant;
    // Like the GoCardless adapter, date card purchases by when they were made.
    // Credit card purchases can be booked weeks later, which would also put
    // the booked entry too far from its pending one to be matched. The text
    // carries the same date when transaction_date is missing.
    const purchaseDate =
      usableDate(effectiveTx.transaction_date) || purchase.purchaseDate;
    if (purchaseDate) {
      normalized.date = purchaseDate;
    }
    return normalized;
  },
};

export default SwedbankLatvia;
