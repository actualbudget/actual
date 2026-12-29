import type {
  BankSyncTransaction,
  EnableBankingTransaction,
} from '#app-enablebanking/services/enablebanking-service';

import type { EnableBankingAspsp, IEnableBankingBank } from './bank.interface';
import IngGermanyBank, { hasIngGermanyRemittanceMetadata } from './ing_de';
import IngItalyBank from './ing_it';
import IntegrationBank from './integration-bank';

function isIngWithoutCountry(aspsp?: EnableBankingAspsp): boolean {
  const country = aspsp?.country?.trim().toUpperCase();
  return aspsp?.name?.trim().toUpperCase() === 'ING' && !country;
}

const IngCountryFallbackBank: IEnableBankingBank = {
  ...IntegrationBank,

  matches: isIngWithoutCountry,

  normalizeTransaction(
    tx: EnableBankingTransaction,
    editedTransaction?: Partial<EnableBankingTransaction>,
  ): BankSyncTransaction {
    const effectiveTx = editedTransaction
      ? { ...tx, ...editedTransaction }
      : tx;
    const bank = hasIngGermanyRemittanceMetadata(effectiveTx)
      ? IngGermanyBank
      : IngItalyBank;

    return bank.normalizeTransaction(tx, editedTransaction);
  },
};

export default IngCountryFallbackBank;
