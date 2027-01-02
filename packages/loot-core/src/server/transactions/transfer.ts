import * as db from '#server/db';
import type { AccountEntity, TransactionEntity } from '#types/models';

import { runRules } from './transaction-rules';

type TransferTransaction = Pick<
  TransactionEntity,
  | 'account'
  | 'amount'
  | 'date'
  | 'is_child'
  | 'is_parent'
  | 'notes'
  | 'payee'
  | 'schedule'
  | 'transfer_id'
> & { id?: TransactionEntity['id'] };

async function getPayee(acct: AccountEntity['id']) {
  return db.first<db.DbPayee>('SELECT * FROM payees WHERE transfer_acct = ?', [
    acct,
  ]);
}

async function getTransferredAccount(transaction: TransferTransaction) {
  if (transaction.payee) {
    const result = await db.first<Pick<db.DbViewPayee, 'transfer_acct'>>(
      'SELECT transfer_acct FROM v_payees WHERE id = ?',
      [transaction.payee],
    );

    return result?.transfer_acct || null;
  }
  return null;
}

async function clearCategory(
  transaction: TransferTransaction,
  transferAcct: AccountEntity['id'],
) {
  const fromAccount = await db.first<Pick<db.DbAccount, 'offbudget'>>(
    'SELECT offbudget FROM accounts WHERE id = ?',
    [transaction.account],
  );
  const toAccount = await db.first<Pick<db.DbAccount, 'offbudget'>>(
    'SELECT offbudget FROM accounts WHERE id = ?',
    [transferAcct],
  );
  if (!fromAccount || !toAccount) {
    throw new Error('Transfer account not found');
  }
  const { offbudget: fromOffBudget } = fromAccount;
  const { offbudget: toOffBudget } = toAccount;

  // If the transfer is between two on budget or two off budget accounts,
  // we should clear the category, because the category is not relevant
  if (fromOffBudget === toOffBudget) {
    await db.updateTransaction({ id: transaction.id, category: null });
    if (transaction.transfer_id) {
      await db.updateTransaction({
        id: transaction.transfer_id,
        category: null,
      });
    }
    return true;
  }
  return false;
}

export async function addTransfer(
  transaction: TransferTransaction,
  transferredAccount: AccountEntity['id'],
) {
  if (transaction.is_parent) {
    // For split transactions, we should create transfers using child transactions.
    // This is to ensure that the amounts received by the transferred account
    // reflects the amounts in the child transactions and not the parent transaction
    // amount which is the total amount.
    return null;
  }

  const fromPayeeRow = await db.first<Pick<db.DbPayee, 'id'>>(
    'SELECT id FROM payees WHERE transfer_acct = ?',
    [transaction.account],
  );
  if (!fromPayeeRow) {
    throw new Error('Transfer payee not found');
  }
  const { id: fromPayee } = fromPayeeRow;

  const transferTransaction = {
    account: transferredAccount,
    amount: -transaction.amount,
    payee: fromPayee,
    date: transaction.date,
    transfer_id: transaction.id,
    notes: transaction.notes || null,
    schedule: transaction.schedule,
    cleared: false,
  };
  const { notes, cleared, schedule } = await runRules(transferTransaction);
  const matchedSchedule = schedule ?? transaction.schedule;

  const id = await db.insertTransaction({
    ...transferTransaction,
    notes,
    cleared,
    schedule: matchedSchedule,
  });

  await db.updateTransaction({
    id: transaction.id,
    transfer_id: id,
    ...(matchedSchedule ? { schedule: matchedSchedule } : {}),
  });
  const categoryCleared = await clearCategory(transaction, transferredAccount);

  return {
    id: transaction.id,
    transfer_id: id,
    ...(categoryCleared ? { category: null } : {}),
  };
}

async function linkExistingTransfer(
  transaction: TransferTransaction,
  transferredAccount: AccountEntity['id'],
  excludeIds?: ReadonlySet<string>,
) {
  if (
    !transaction.id ||
    transaction.is_parent ||
    transaction.is_child ||
    transaction.amount === 0 ||
    transferredAccount === transaction.account
  ) {
    return null;
  }

  const allCandidates = await db.all<
    Pick<db.DbViewTransaction, 'id' | 'notes' | 'schedule'>
  >(
    `SELECT t.id, t.notes, t.schedule
     FROM v_transactions t
     LEFT JOIN v_payees p ON p.id = t.payee
     WHERE t.account = ?
       AND t.date = ?
       AND t.amount = ?
       AND t.transfer_id IS NULL
       AND t.is_parent = 0
       AND t.is_child = 0
       AND t.reconciled = 0
       AND IFNULL(t.starting_balance_flag, 0) = 0
       AND t.id != ?
       AND (p.transfer_acct IS NULL OR p.transfer_acct = ?)`,
    [
      transferredAccount,
      db.toDateRepr(transaction.date),
      -transaction.amount,
      transaction.id,
      transaction.account,
    ],
  );

  // Exclude candidates already claimed earlier in the same batchMessages block
  // before CRDT updates are flushed to SQLite.
  const candidates = excludeIds
    ? allCandidates.filter(candidate => !excludeIds.has(candidate.id))
    : allCandidates;

  // Only link when there is an unambiguous single match.
  if (candidates.length !== 1) {
    return null;
  }

  const candidate = candidates[0];
  const fromPayeeRow = await db.first<Pick<db.DbPayee, 'id'>>(
    'SELECT id FROM payees WHERE transfer_acct = ?',
    [transaction.account],
  );
  if (!fromPayeeRow) {
    throw new Error('Transfer payee not found');
  }

  const matchedSchedule = candidate.schedule || transaction.schedule || null;

  await db.updateTransaction({
    id: candidate.id,
    payee: fromPayeeRow.id,
    transfer_id: transaction.id,
    ...(!candidate.notes && transaction.notes
      ? { notes: transaction.notes }
      : {}),
    ...(matchedSchedule && !candidate.schedule
      ? { schedule: matchedSchedule }
      : {}),
  });

  await db.updateTransaction({
    id: transaction.id,
    transfer_id: candidate.id,
    ...(matchedSchedule && !transaction.schedule
      ? { schedule: matchedSchedule }
      : {}),
  });

  const categoryCleared = await clearCategory(
    { ...transaction, transfer_id: candidate.id },
    transferredAccount,
  );

  return {
    id: transaction.id,
    transfer_id: candidate.id,
    ...(categoryCleared ? { category: null } : {}),
  };
}

export async function removeTransfer(transaction: TransferTransaction) {
  const transferTrans = transaction.transfer_id
    ? await db.getTransaction(transaction.transfer_id)
    : undefined;

  // Perform operations on the transfer transaction only
  // if it is found. For example: when users delete both
  // (in & out) transfer transactions at the same time -
  // transfer transaction will not be found.
  if (transferTrans) {
    if (transferTrans.is_child) {
      // If it's a child transaction, we don't delete it because that
      // would invalidate the whole split transaction. Instead of turn
      // it into a normal transaction
      await db.updateTransaction({
        id: transaction.transfer_id,
        transfer_id: null,
        payee: null,
      });
    } else {
      await db.deleteTransaction({ id: transaction.transfer_id });
    }
  }
  await db.updateTransaction({ id: transaction.id, transfer_id: null });
  return { id: transaction.id, transfer_id: null };
}

export async function updateTransfer(
  transaction: TransferTransaction,
  transferredAccount: AccountEntity['id'],
) {
  const payee = await getPayee(transaction.account);
  if (!payee) {
    throw new Error('Transfer payee not found');
  }

  await db.updateTransaction({
    id: transaction.transfer_id,
    account: transferredAccount,
    // Make sure to update the payee on the other side in case the
    // user moved this transaction into another account
    payee: payee.id,
    notes: transaction.notes,
    amount: -transaction.amount,
    schedule: transaction.schedule,
  });

  const categoryCleared = await clearCategory(transaction, transferredAccount);
  if (categoryCleared) {
    return { id: transaction.id, category: null };
  }
}

export async function onInsert(transaction: TransferTransaction) {
  const transferredAccount = await getTransferredAccount(transaction);

  if (transferredAccount) {
    return addTransfer(transaction, transferredAccount);
  }
}

export async function onDelete(transaction: TransferTransaction) {
  if (transaction.transfer_id) {
    await removeTransfer(transaction);
  }
}

export async function onUpdate(
  transaction: TransferTransaction,
  options?: { linkExisting?: boolean; excludeIds?: ReadonlySet<string> },
) {
  const transferredAccount = await getTransferredAccount(transaction);

  if (transaction.is_parent) {
    return removeTransfer(transaction);
  }

  if (transferredAccount && !transaction.transfer_id) {
    if (options?.linkExisting) {
      const linked = await linkExistingTransfer(
        transaction,
        transferredAccount,
        options.excludeIds,
      );
      if (linked) {
        return linked;
      }
    }
    return addTransfer(transaction, transferredAccount);
  }

  if (!transferredAccount && transaction.transfer_id) {
    return removeTransfer(transaction);
  }

  if (transferredAccount && transaction.transfer_id) {
    return updateTransfer(transaction, transferredAccount);
  }
}
