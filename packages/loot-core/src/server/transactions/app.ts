import { createApp } from '#server/app';
import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { mutator } from '#server/mutators';
import { undoable } from '#server/undo';
import { q, Query } from '#shared/query';
import type { QueryState } from '#shared/query';
import { ungroupTransaction } from '#shared/transactions';
import { validForTransfer } from '#shared/transfer';
import type {
  AccountEntity,
  CategoryGroupEntity,
  PayeeEntity,
  TransactionEntity,
} from '#types/models';

import { exportQueryToCSV, exportToCSV } from './export/export-to-csv';
import { parseFile } from './import/parse-file';
import type { ParseFileOptions } from './import/parse-file';
import { mergeTransactions } from './merge';
import { runRules } from './transaction-rules';
import { linkTransfer } from './transfer';

import { batchUpdateTransactions } from '.';

export type TransactionHandlers = {
  'transactions-batch-update': typeof handleBatchUpdateTransactions;
  'transaction-add': typeof addTransaction;
  'transaction-update': typeof updateTransaction;
  'transaction-delete': typeof deleteTransaction;
  'transaction-move': typeof moveTransaction;
  'transactions-parse-file': typeof parseTransactionsFile;
  'transactions-export': typeof exportTransactions;
  'transactions-export-query': typeof exportTransactionsQuery;
  'transactions-merge': typeof mergeTransactions;
  'transactions-link-transfer': typeof linkTransactionsAsTransfer;
  'transactions-unlink-transfer': typeof unlinkTransfer;
  'get-earliest-transaction': typeof getEarliestTransaction;
  'get-latest-transaction': typeof getLatestTransaction;
};

async function handleBatchUpdateTransactions({
  added,
  deleted,
  updated,
  learnCategories,
  runTransfers = true,
  transferMatches,
}: Parameters<typeof batchUpdateTransactions>[0]) {
  const result = await batchUpdateTransactions({
    added,
    updated,
    deleted,
    learnCategories,
    runTransfers,
    transferMatches,
  });

  return result;
}

async function linkTransactionsAsTransfer({
  ids,
}: {
  ids: [TransactionEntity['id'], TransactionEntity['id']];
}) {
  if (ids?.length !== 2 || ids[0] === ids[1]) {
    throw new Error(
      'Linking a transfer is only possible with 2 distinct transactions, but found ' +
        JSON.stringify(ids),
    );
  }
  const [from, to] = await Promise.all(ids.map(id => db.getTransaction(id)));
  if (!from || !to) {
    throw new Error('Transaction not found: ' + (from ? ids[1] : ids[0]));
  }
  // A split transfers through its children, never through the parent
  if (from.is_parent || to.is_parent) {
    throw new Error('A split parent cannot be linked as a transfer');
  }
  if (!validForTransfer(from, to)) {
    throw new Error(
      'Transactions must be in different accounts, have opposite amounts, and not already be transfers',
    );
  }
  await linkTransfer(from, to);
  return {};
}

// Turns both sides of a transfer back into normal transactions, keeping both.
// Nothing stores the payee a side had before it was linked, so each side gets
// the payee its bank or file reported, and the rules run again.
async function unlinkTransfer({ id }: { id: TransactionEntity['id'] }) {
  const transaction = await db.getTransaction(id);
  if (!transaction?.transfer_id) {
    return {};
  }
  const sides = [transaction, await db.getTransaction(transaction.transfer_id)];

  const updated: TransactionEntity[] = [];
  for (const side of sides.filter(Boolean)) {
    let payee = null;
    if (side.imported_payee) {
      payee =
        (await db.getPayeeByName(side.imported_payee))?.id ??
        (await db.insertPayee({ name: side.imported_payee }));
    }
    const ruled = await runRules({
      ...side,
      payee,
      transfer_id: null,
    });
    updated.push(...ungroupTransaction(ruled));
  }
  await batchUpdateTransactions({ updated });
  return {};
}

async function addTransaction(transaction: TransactionEntity) {
  await handleBatchUpdateTransactions({ added: [transaction] });
  return {};
}

async function updateTransaction(transaction: TransactionEntity) {
  await handleBatchUpdateTransactions({ updated: [transaction] });
  return {};
}

async function deleteTransaction(transaction: Pick<TransactionEntity, 'id'>) {
  await handleBatchUpdateTransactions({ deleted: [transaction] });
  return {};
}

async function moveTransaction({
  id,
  accountId,
  targetId,
}: {
  id: string;
  accountId: string;
  targetId: string | null;
}) {
  // Fetch the transaction to validate it exists and verify account
  const transaction = await db.getTransaction(id);
  if (!transaction) {
    throw new Error(`Transaction not found: ${id}`);
  }

  // Validate that the provided accountId matches the transaction's actual account
  // This prevents sort order calculations against the wrong account
  if (transaction.account !== accountId) {
    throw new Error(
      `Account mismatch: transaction belongs to account ${transaction.account}, not ${accountId}`,
    );
  }

  // Child transactions can be reordered within their parent's children
  // The db.moveTransaction handles the sibling-scoped reordering for children

  await db.moveTransaction(id, accountId, targetId);
  return {};
}

async function parseTransactionsFile({
  filepath,
  options,
}: {
  filepath: string;
  options: ParseFileOptions;
}) {
  return parseFile(filepath, options);
}

async function exportTransactions({
  transactions,
  accounts,
  categoryGroups,
  payees,
}: {
  transactions: TransactionEntity[];
  accounts: AccountEntity[];
  categoryGroups: CategoryGroupEntity[];
  payees: PayeeEntity[];
}) {
  return exportToCSV(transactions, accounts, categoryGroups, payees);
}

async function exportTransactionsQuery({
  query: queryState,
}: {
  query: QueryState;
}) {
  return exportQueryToCSV(new Query(queryState));
}

async function getEarliestTransaction() {
  const { data } = await aqlQuery(
    q('transactions')
      .options({ splits: 'none' })
      .orderBy({ date: 'asc' })
      .select('*')
      .limit(1),
  );
  return data[0] || null;
}

async function getLatestTransaction() {
  const { data } = await aqlQuery(
    q('transactions')
      .options({ splits: 'none' })
      .orderBy({ date: 'desc' })
      .select('*')
      .limit(1),
  );
  return data[0] || null;
}

export const app = createApp<TransactionHandlers>();

app.method(
  'transactions-batch-update',
  mutator(undoable(handleBatchUpdateTransactions)),
);
app.method('transactions-merge', mutator(undoable(mergeTransactions)));
app.method(
  'transactions-link-transfer',
  mutator(undoable(linkTransactionsAsTransfer)),
);
app.method('transactions-unlink-transfer', mutator(undoable(unlinkTransfer)));

app.method('transaction-add', mutator(addTransaction));
app.method('transaction-update', mutator(updateTransaction));
app.method('transaction-delete', mutator(deleteTransaction));
app.method('transaction-move', mutator(undoable(moveTransaction)));
app.method('transactions-parse-file', mutator(parseTransactionsFile));
app.method('transactions-export', mutator(exportTransactions));
app.method('transactions-export-query', mutator(exportTransactionsQuery));
app.method('get-earliest-transaction', getEarliestTransaction);
app.method('get-latest-transaction', getLatestTransaction);
