import { isInstallmentExpense } from '@actual-app/core/shared/installments';
import type {
  AccountEntity,
  PayeeEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';

export function canPayInInstallments(
  transaction: TransactionEntity,
  accounts: readonly AccountEntity[],
  payees: readonly PayeeEntity[],
): boolean {
  if (!isInstallmentExpense(transaction)) {
    return false;
  }
  const account = accounts.find(a => a.id === transaction.account);
  return (
    !!account &&
    !account.offbudget &&
    !account.closed &&
    !account.tombstone &&
    !payees.find(p => p.id === transaction.payee)?.transfer_acct
  );
}
