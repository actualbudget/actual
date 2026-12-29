import type {
  BankSyncBalance,
  BankSyncTransaction,
  EnableBankingTransaction,
} from '#app-enablebanking/services/enablebanking-service';

export type EnableBankingAspsp = {
  name?: string | null;
  country?: string | null;
};

export type IEnableBankingBank = {
  /**
   * Returns whether this bank adapter handles the given ASPSP.
   */
  matches: (aspsp?: EnableBankingAspsp) => boolean;

  /** Overrides whether authorization requests consent for extended transaction history. */
  transactionsExtendedHistory?: boolean;

  /** Called only when no closing available or booked balance is present. */
  getFallbackBalance: (
    balances: readonly BankSyncBalance[],
  ) => BankSyncBalance | undefined;

  /**
   * Normalizes a raw Enable Banking transaction.
   */
  normalizeTransaction: (
    tx: EnableBankingTransaction,
    editedTransaction?: Partial<EnableBankingTransaction>,
  ) => BankSyncTransaction;
};
