import type { TransactionEntity } from '#types/models';

// The two sides of a transfer don't always post on the same day, for example
// when a transfer is made right before a weekend.
export const TRANSFER_MATCH_WINDOW_DAYS = 4;

export function validForTransfer(
  fromTransaction: TransactionEntity,
  toTransaction: TransactionEntity,
) {
  if (
    // not already a transfer or a split parent (splits transfer via children)
    [fromTransaction, toTransaction].every(
      tran => tran.transfer_id == null && !tran.is_parent,
    ) &&
    fromTransaction.account !== toTransaction.account && // belong to different accounts
    fromTransaction.amount + toTransaction.amount === 0 // amount must zero each other out
  ) {
    return true;
  }
  return false;
}
