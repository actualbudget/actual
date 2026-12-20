import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { validForMergeExplanation } from '#shared/merge';
import { q } from '#shared/query';
import {
  deleteTransaction as sharedDeleteTransaction,
  ungroupTransactions,
} from '#shared/transactions';
import type { TransactionEntity } from '#types/models';

import {
  isExchangeRow,
  isForeignAccount,
  replaceExchangeTotal,
} from './foreign-guard';

import { batchUpdateTransactions } from '.';

export async function mergeTransactions(
  transactions: Pick<TransactionEntity, 'id'>[],
): Promise<TransactionEntity['id']> {
  // make sure all values have ids
  const txIds = transactions?.map(x => x?.id).filter(Boolean) || [];
  if (txIds.length !== 2 || new Set(txIds).size !== 2) {
    throw new Error(
      'Merging is only possible with 2 distinct transactions, but found ' +
        JSON.stringify(transactions),
    );
  }
  const [a, b] = await mapAndValidateTransactions(txIds[0], txIds[1]);
  // Merging would relink an exchange leg generically; checked before any
  // link is cleared. Only an imported row confirming a scheduled exchange's
  // amount merges into one.
  if (await isExchangeRow(a.id)) return confirmScheduledExchange(a, b);
  if (await isExchangeRow(b.id)) return confirmScheduledExchange(b, a);
  if (a.amount !== b.amount) {
    throw new Error('Cannot merge transactions with different amounts');
  }
  if (
    (await isForeignAccount(a.account)) ||
    (await isForeignAccount(b.account))
  ) {
    // Only identical pairs without split children can merge until an
    // explicit correction workflow exists.
    if (
      a.account !== b.account ||
      a.amount !== b.amount ||
      a.transaction_amount !== b.transaction_amount ||
      a.is_parent ||
      b.is_parent
    ) {
      throw new Error('multicurrency-merge-unavailable');
    }
  }
  const aTransferId = a.transfer_id;
  const bTransferId = b.transfer_id;

  // we don't need all the transfer logic if there are no transfers.
  if (!aTransferId && !bTransferId) return mergeTransactionsNoTransfer(a, b);

  const transferAccount = aTransferId ? a.payee : b.payee;

  await setTransfers([a.id, b.id, aTransferId, bTransferId], null);
  const transferId = await mergeTransfers(aTransferId, bTransferId);
  const keptTxId = await mergeTransactionsNoTransfer(a, b);
  if (transferId) {
    await db.updateTransaction({
      id: keptTxId,
      transfer_id: transferId,
      payee: transferAccount,
    });
    await db.updateTransaction({ id: transferId, transfer_id: keptTxId });
  }

  // transfers to an off-budget account have a category. Transfers to on-budget do not, so
  // when a regular transaction is merged with a non-transfer, we need to make sure any category
  // in the non-transfer is cleared out.
  //
  // However, we cannot blindly clear categories because if the transfer is to an off-budget account then
  // we need to keep the regular merge logic that was performed in mergeTransactionsNoTransfer.
  //
  // We don't have to worry about the transfer transactions in the other account because
  // either there is one transaction or there are two transfers, which does not enter this error state
  if (transferAccount && !(aTransferId && bTransferId)) {
    const payee = await db.getPayee(transferAccount);
    const account = await db.getAccount(payee?.transfer_acct ?? '');
    if (account && !account.offbudget) {
      await db.updateTransaction({ id: keptTxId, category: null });
    }
  }

  return keptTxId;
}

function setTransfers(
  txIds: (TransactionEntity['id'] | undefined)[],
  transfer_id: string | null | undefined,
) {
  return Promise.all(
    txIds
      .filter(Boolean)
      .map(txId =>
        db.updateTransaction({ id: txId, transfer_id: transfer_id ?? null }),
      ),
  );
}

async function mergeTransfers(
  aTransferId: TransactionEntity['id'] | undefined,
  bTransferId: TransactionEntity['id'] | undefined,
) {
  // if only one is a transfer, we can skip merging
  if (!aTransferId) return bTransferId;
  if (!bTransferId) return aTransferId;

  // clear transfers and merge
  const [aTransfer, bTransfer] = await mapAndValidateTransactions(
    aTransferId,
    bTransferId,
  );
  await setTransfers([aTransfer.id, bTransfer.id], null);
  return mergeTransactionsNoTransfer(aTransfer, bTransfer);
}

/**
 * Replaces a fee-free scheduled exchange leg's amount with an imported
 * row's, keeps the import's identity on the leg, and deletes the row.
 */
async function confirmScheduledExchange(
  leg: TransactionEntity,
  imported: TransactionEntity,
): Promise<TransactionEntity['id']> {
  if (
    imported.transfer_id ||
    imported.is_parent ||
    imported.is_child ||
    imported.reconciled
  ) {
    throw new Error('multicurrency-merge-unavailable');
  }
  const native = (await isForeignAccount(leg.account))
    ? imported.transaction_amount
    : imported.amount;
  const replacement =
    native == null ? null : await replaceExchangeTotal(leg.id, native);
  if (replacement?.status !== 'ok') {
    throw new Error('multicurrency-merge-unavailable');
  }
  await batchUpdateTransactions({
    updated: [
      {
        ...replacement.write,
        // The merged row is the bank's record, so its identity wins.
        imported_id: imported.imported_id ?? leg.imported_id,
        imported_payee: imported.imported_payee ?? leg.imported_payee,
        cleared: !!(leg.cleared || imported.cleared),
        raw_synced_data: imported.raw_synced_data ?? leg.raw_synced_data,
      },
    ],
    deleted: [{ id: imported.id }],
    exchangeReplacements: new Set([leg.id]),
  });
  return leg.id;
}

async function mapAndValidateTransactions(
  aId: TransactionEntity['id'],
  bId: TransactionEntity['id'],
): Promise<TransactionEntity[]> {
  // get most recent transactions
  const a: TransactionEntity = await db.getTransaction(aId);
  const b: TransactionEntity = await db.getTransaction(bId);

  const validForMergeError = validForMergeExplanation(a, b);
  if (validForMergeError) {
    throw new Error(validForMergeError);
  }
  return [a, b];
}

export async function mergeTransactionsNoTransfer(
  a: TransactionEntity,
  b: TransactionEntity,
): Promise<TransactionEntity['id']> {
  const { keep, drop } = determineKeepDrop(a, b);

  // Load subtransactions with a single query, then split by parent_id in memory
  const keepSubtransactions: db.DbViewTransaction[] = [];
  const dropSubtransactions: db.DbViewTransaction[] = [];
  const parents: string[] = [];
  if (keep.is_parent) parents.push(keep.id);
  if (drop.is_parent) parents.push(drop.id);

  let rows: db.DbViewTransaction[] = [];
  if (parents.length === 2) {
    rows = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions WHERE parent_id IN (?, ?)',
      parents,
    );
  } else if (parents.length === 1) {
    rows = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions WHERE parent_id = ?',
      parents,
    );
  } // else: both are non-parents → rows stays []

  for (const row of rows) {
    if (row.parent_id === keep.id) keepSubtransactions.push(row);
    else if (row.parent_id === drop.id) dropSubtransactions.push(row);
  }

  // Determine which transaction has subtransactions (split categories)
  const keepHasSubtransactions = keepSubtransactions.length > 0;
  const dropHasSubtransactions = dropSubtransactions.length > 0;

  // If keep doesn't have subtransactions but drop does, transfer them
  if (!keepHasSubtransactions && dropHasSubtransactions) {
    // Update each subtransaction to point to the kept parent
    await Promise.all(
      dropSubtransactions.map(sub =>
        db.updateTransaction({
          id: sub.id,
          parent_id: keep.id,
        } as TransactionEntity),
      ),
    );
    // Mark keep as a parent transaction
    await db.updateTransaction({
      id: keep.id,
      is_parent: true,
      category: null, // Parent transactions with splits shouldn't have a category
      payee: keep.payee || drop.payee,
      notes: keep.notes || drop.notes,
      cleared: keep.cleared || drop.cleared,
      reconciled: keep.reconciled || drop.reconciled,
      schedule: keep.schedule || drop.schedule,
    } as unknown as TransactionEntity);
  } else {
    // Normal merge without subtransactions
    await db.updateTransaction({
      id: keep.id,
      payee: keep.payee || drop.payee,
      category: keep.category || drop.category,
      notes: keep.notes || drop.notes,
      cleared: keep.cleared || drop.cleared,
      reconciled: keep.reconciled || drop.reconciled,
      schedule: keep.schedule || drop.schedule,
    } as TransactionEntity);
  }

  // Delete the dropped transaction using shared deleteTransaction to
  // intelligently handle possible parent/child cascading logic
  const { data: transactionsToDelete } = await aqlQuery(
    q('transactions')
      .filter({ id: drop.id })
      .select('*')
      .options({ splits: 'grouped' }),
  );
  const ungroupedTransactions = ungroupTransactions(transactionsToDelete);
  if (ungroupedTransactions.length > 0) {
    const { diff } = sharedDeleteTransaction(ungroupedTransactions, drop.id);
    await batchUpdateTransactions(diff);
  }

  return keep.id;
}

function determineKeepDrop(
  a: TransactionEntity,
  b: TransactionEntity,
): { keep: TransactionEntity; drop: TransactionEntity } {
  // if one is imported through bank sync and the other is manual,
  // keep the imported transaction
  if (b.imported_id && !a.imported_id) {
    return { keep: b, drop: a };
  } else if (a.imported_id && !b.imported_id) {
    return { keep: a, drop: b };
  }

  // same logic but for imported transactions
  if (b.imported_payee && !a.imported_payee) {
    return { keep: b, drop: a };
  } else if (a.imported_payee && !b.imported_payee) {
    return { keep: a, drop: b };
  }

  // keep the earlier transaction
  if (a.date.localeCompare(b.date) < 0) {
    return { keep: a, drop: b };
  } else {
    return { keep: b, drop: a };
  }
}
