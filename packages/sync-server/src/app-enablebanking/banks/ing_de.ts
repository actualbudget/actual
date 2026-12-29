import type {
  BankSyncTransaction,
  EnableBankingTransaction,
} from '#app-enablebanking/services/enablebanking-service';

import type { EnableBankingAspsp, IEnableBankingBank } from './bank.interface';
import IntegrationBank from './integration-bank';

const ING_GERMANY_METADATA_RE =
  /^\s*(?:(?:mandatereference|creditorid):[^,]*,\s*)*remittanceinformation:\s*/i;

export function isIngGermany(aspsp?: EnableBankingAspsp): boolean {
  return (
    aspsp?.name?.trim().toUpperCase() === 'ING' &&
    aspsp.country?.trim().toUpperCase() === 'DE'
  );
}

export function hasIngGermanyRemittanceMetadata(
  transaction: EnableBankingTransaction,
): boolean {
  return (
    transaction.remittance_information?.some(remittance =>
      ING_GERMANY_METADATA_RE.test(remittance.trim()),
    ) ?? false
  );
}

function stripIngGermanyRemittancePrefix(remittance: string): string {
  return remittance.replace(ING_GERMANY_METADATA_RE, '').trim();
}

const IngGermanyBank: IEnableBankingBank = {
  ...IntegrationBank,

  matches: isIngGermany,

  normalizeTransaction(
    tx: EnableBankingTransaction,
    editedTransaction?: Partial<EnableBankingTransaction>,
  ): BankSyncTransaction {
    const effectiveTx = editedTransaction
      ? { ...tx, ...editedTransaction }
      : tx;
    const remittanceInformation = effectiveTx.remittance_information
      ?.map(stripIngGermanyRemittancePrefix)
      .filter(Boolean);
    const normalized = IntegrationBank.normalizeTransaction({
      ...effectiveTx,
      remittance_information: remittanceInformation,
    });

    normalized.remittance_information = effectiveTx.remittance_information;
    normalized.notes = normalized.remittanceInformationUnstructured;
    return normalized;
  },
};

export default IngGermanyBank;
