import type { Database, TransactionOptions } from './types';

// Transactions for engines that only run SQL text: a nested call becomes a
// savepoint of the one already open.
export function createTransactions(
  execQuery: (db: Database, sql: string) => void,
) {
  let transactionDepth = 0;

  function transaction(
    db: Database,
    fn: () => void,
    { immediate = false }: TransactionOptions = {},
  ) {
    let before, after, undo;
    if (transactionDepth > 0) {
      before = 'SAVEPOINT __actual_sp';
      after = 'RELEASE __actual_sp';
      undo = 'ROLLBACK TO __actual_sp';
    } else {
      before = immediate ? 'BEGIN IMMEDIATE' : 'BEGIN';
      after = 'COMMIT';
      undo = 'ROLLBACK';
    }

    execQuery(db, before);
    transactionDepth++;

    try {
      fn();
      execQuery(db, after);
    } catch (ex) {
      execQuery(db, undo);

      if (undo !== 'ROLLBACK') {
        execQuery(db, after);
      }

      throw ex;
    } finally {
      transactionDepth--;
    }
  }

  // **Important**: this is an unsafe function since sqlite executes
  // executes statements sequentially. It would be easy for other code
  // to run statements in between our transaction and get caught up in
  // it. This is rarely used, and only needed for specific cases (like
  // batch importing a bunch of data). Don't use this.
  async function asyncTransaction(db: Database, fn: () => Promise<void>) {
    // Support nested transactions by "coalescing" them into the parent
    // one if one is already started
    if (transactionDepth === 0) {
      execQuery(db, 'BEGIN TRANSACTION');
    }
    transactionDepth++;

    try {
      await fn();
    } finally {
      transactionDepth--;
      // We always commit because rollback is more dangerous - any
      // queries that ran *in-between* this async function would be
      // lost. Right now we are only using transactions for speed
      // purposes unfortunately
      if (transactionDepth === 0) {
        execQuery(db, 'COMMIT');
      }
    }
  }

  return { transaction, asyncTransaction };
}
