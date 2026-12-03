// @ts-strict-ignore

import * as connection from '#platform/server/connection';
import * as db from '#server/db';
import { incrFetch, whereIn } from '#server/db/util';
import { batchMessages } from '#server/sync';
import type { Diff } from '#shared/util';
import type { PayeeEntity, TransactionEntity } from '#types/models';

import { preflightTransactionWrites, queuedAccount } from './foreign-guard';
import * as rules from './transaction-rules';
import * as transfer from './transfer';

async function idsWithChildren(ids: string[]) {
  const whereIds = whereIn(ids, 'parent_id');
  const rows = await db.all<Pick<db.DbViewTransactionInternal, 'id'>>(
    `SELECT id FROM v_transactions_internal WHERE ${whereIds}`,
  );
  const set = new Set(ids);
  for (const row of rows) {
    set.add(row.id);
  }
  return [...set];
}

async function getTransactionsByIds(
  ids: string[],
): Promise<TransactionEntity[]> {
  // TODO: convert to whereIn
  //
  // or better yet, use ActualQL
  return incrFetch(
    (query, params) => db.selectWithSchema('transactions', query, params),
    ids,

    id => `id = '${id}'`,
    where => `SELECT * FROM v_transactions_internal WHERE ${where}`,
  );
}

/** Off-budget account transactions and split parents have no category. */
export function clearDisallowedCategory(
  transaction: Pick<TransactionEntity, 'category' | 'is_parent'>,
  account: Pick<db.DbAccount, 'offbudget'> | null | undefined,
) {
  if (transaction.is_parent || account?.offbudget === 1) {
    transaction.category = null;
  }
}

export async function batchUpdateTransactions({
  added,
  deleted,
  updated,
  learnCategories = false,
  detectOrphanPayees = true,
  runTransfers = true,
  exchangeReplacements,
}: Partial<Diff<TransactionEntity>> & {
  learnCategories?: boolean;
  detectOrphanPayees?: boolean;
  runTransfers?: boolean;
  /** Exchange legs whose amount an import replaces. */
  exchangeReplacements?: ReadonlySet<string>;
}) {
  // A tombstoning update is a deletion, so it gets the same child and
  // transfer cleanup.
  const tombstoned = updated?.filter(update => update.tombstone) ?? [];
  if (tombstoned.length > 0) {
    updated = updated.filter(update => !update.tombstone);
    deleted = [...(deleted ?? []), ...tombstoned.map(({ id }) => ({ id }))];
  }

  // An update to a row added in the same batch is part of that row, so the
  // row is written and gets its transfer hook once, in its final state.
  if (added?.length && updated?.length) {
    const addedIds = new Set(added.map(row => row.id));
    added = added.map(row =>
      updated
        .filter(patch => patch.id === row.id)
        .reduce<TransactionEntity>(
          (merged, patch) => ({ ...merged, ...patch }),
          row,
        ),
    );
    updated = updated.filter(patch => !addedIds.has(patch.id));
  }

  // Reject the whole batch before any write or side effect, including the
  // counterparts its new foreign transfers will get.
  await preflightTransactionWrites(
    { added, updated, deleted },
    { runTransfers, exchangeReplacements },
  );
  if (runTransfers) {
    await transfer.preflightNewForeignTransfers(added ?? [], updated ?? []);
  }

  // Track the ids of each type of transaction change (see below for why)
  let addedIds = [];
  const updatedIds = updated ? updated.map(u => u.id) : [];
  const deletedIds = deleted
    ? await idsWithChildren(deleted.map(d => d.id))
    : [];

  const oldPayees = new Set<PayeeEntity['id']>();

  // Accounts are only needed to clear the category of off-budget
  // transactions, so skip the read for edits that don't set an account
  const needsAccounts =
    (added?.length ?? 0) > 0 ||
    (updated?.some(transaction => transaction.account) ?? false);
  const accounts = needsAccounts
    ? await db.all<db.DbAccount>('SELECT * FROM accounts WHERE tombstone = 0')
    : [];

  // We need to get all the payees of updated transactions _before_
  // making changes
  if (updated) {
    const descUpdatedIds = updated
      .filter(update => update.payee)
      .map(update => update.id);

    const transactions = await getTransactionsByIds(descUpdatedIds);

    for (let i = 0; i < transactions.length; i++) {
      oldPayees.add(transactions[i].payee);
    }
  }

  // Apply all the updates. We can batch this now! This is important
  // and makes bulk updates much faster
  await batchMessages(async () => {
    if (added) {
      addedIds = await Promise.all(
        added.map(async t => {
          // An account linked in the same batch is not stored yet.
          clearDisallowedCategory(
            t,
            accounts.find(acct => acct.id === t.account) ??
              queuedAccount(t.account),
          );
          // Preflight validated the whole request, transfer links included.
          return db.insertTransaction(t, { validatedTransfer: true });
        }),
      );
    }

    if (deleted) {
      await Promise.all(
        // It's important to use `deletedIds` and not `deleted` here
        // because we've expanded it to include children above. The
        // inconsistency of the delete APIs is annoying and should
        // be fixed (it should only take an id)
        deletedIds.map(async id => {
          await db.deleteTransaction({ id });
        }),
      );
    }

    if (updated) {
      await Promise.all(
        updated.map(async t => {
          if (t.account) {
            // Moving transactions off budget always clears the category.
            clearDisallowedCategory(
              t,
              accounts.find(acct => acct.id === t.account),
            );
          }

          await db.updateTransaction(t, {
            validatedTransfer: true,
            exchangeReplacements,
          });
        }),
      );
    }
  });

  // Get all of the full transactions that were changed. This is
  // needed to run any cascading logic that depends on the full
  // transaction. Things like transfers, analyzing rule updates, and
  // more
  //
  // One read for all of them: on the web backend every query is a
  // separate lock/commit cycle against IndexedDB
  const changedTransactions = await getTransactionsByIds([
    ...new Set([...addedIds, ...updatedIds, ...deletedIds]),
  ]);
  const changedById = new Map(
    changedTransactions.map(transaction => [transaction.id, transaction]),
  );
  const pickTransactions = (ids: string[]) =>
    [...new Set(ids)]
      .map(id => changedById.get(id))
      .filter((transaction): transaction is TransactionEntity =>
        Boolean(transaction),
      );
  // Inside an enclosing batch (bank sync) new rows are still queued, so
  // their transfers are built from the rows as written.
  const allAdded = addedIds
    .map((id, index) => changedById.get(id) ?? { ...added[index], id })
    .filter((transaction): transaction is TransactionEntity =>
      Boolean(transaction),
    );
  const allUpdated = pickTransactions(updatedIds);
  const allDeleted = pickTransactions(deletedIds);

  // Post-processing phase: first do any updates to transfers.
  // Transfers update the transactions and we need to return updates
  // to the client so that can apply them. Note that added
  // transactions just return the full transaction.
  const resultAdded = allAdded;
  const resultUpdated = allUpdated;
  let transfersUpdated: Awaited<ReturnType<typeof transfer.onUpdate>>[];

  if (runTransfers) {
    await batchMessages(async () => {
      await Promise.all(allAdded.map(t => transfer.onInsert(t)));

      // Return any updates from here
      transfersUpdated = (
        await Promise.all(allUpdated.map(t => transfer.onUpdate(t)))
      ).filter(Boolean);

      await Promise.all(allDeleted.map(t => transfer.onDelete(t)));
    });
  }

  if (learnCategories) {
    // Analyze any updated categories and update rules to learn from
    // the user's activity
    const ids = new Set([
      ...(added ? added.filter(add => add.category).map(add => add.id) : []),
      ...(updated
        ? updated.filter(update => update.category).map(update => update.id)
        : []),
    ]);
    await rules.updateCategoryRules(
      allAdded.concat(allUpdated).filter(trans => ids.has(trans.id)),
    );
  }

  if (detectOrphanPayees) {
    // Look for any orphaned payees and notify the user about merging
    // them

    if (updated) {
      const newPayeeIds = updated.map(u => u.payee).filter(Boolean);
      if (newPayeeIds.length > 0) {
        const allOrphaned = new Set(await db.getOrphanedPayees());

        const orphanedIds = [...oldPayees].filter(id => allOrphaned.has(id));

        // The client offers to merge into the first updated payee. Account
        // transfer payees cannot be merge targets.
        const target = orphanedIds.length
          ? await db.getPayee(newPayeeIds[0])
          : null;
        if (target && !target.tombstone && target.transfer_acct == null) {
          connection.send('orphaned-payees', {
            orphanedIds,
            updatedPayeeIds: newPayeeIds,
          });
        }
      }
    }
  }

  return {
    added: resultAdded,
    updated: runTransfers ? transfersUpdated : resultUpdated,
    deleted: allDeleted,
    errors: ((added || []) as Partial<TransactionEntity>[])
      .concat(updated || [])
      .flatMap(t => t._ruleErrors || []),
  };
}
