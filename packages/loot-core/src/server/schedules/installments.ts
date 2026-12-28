import { v4 as uuidv4 } from 'uuid';

import * as db from '#server/db';
import { ValidationError } from '#server/errors';
import { batchMessages } from '#server/sync';
import {
  calculateInstallments,
  isInstallmentExpense,
} from '#shared/installments';
import type { InstallmentOptions } from '#shared/installments';
import { currentDay, getDay } from '#shared/months';
import { isPreviewId, isTemporaryId } from '#shared/transactions';
import type {
  RecurConfig,
  RuleActionEntity,
  RuleConditionEntity,
  TransactionEntity,
} from '#types/models';

import { insertSchedule } from './insert-schedule';

export async function createInstallments({
  transaction,
  options,
}: {
  transaction: TransactionEntity;
  options: InstallmentOptions;
}): Promise<void> {
  const { id, account, payee, category, notes } = transaction;
  const installments = calculateInstallments(
    transaction.amount,
    transaction.date,
    options,
  );
  await validatePurchase(transaction);

  // A retry can arrive on a different day, so the first installment's
  // stable id may belong to either a transaction or a schedule.
  const existing = await db.first<{ id: string }>(
    `SELECT id FROM transactions WHERE id = ?
     UNION ALL SELECT id FROM schedules WHERE id = ?`,
    [id, id],
  );
  if (existing) {
    return;
  }

  const today = currentDay();
  await batchMessages(async () => {
    let index = 0;
    while (index < installments.length) {
      const { amount, date } = installments[index];
      const installmentId = index === 0 ? id : uuidv4();
      if (date <= today) {
        await db.insertTransaction({
          id: installmentId,
          account,
          payee,
          category,
          notes,
          date,
          amount,
          cleared: transaction.cleared ?? false,
        });
        index++;
        continue;
      }

      // A schedule needs a fixed amount and day. Only a first payment
      // delayed until the purchase can fall later than the requested day.
      let end = index + 1;
      if (getDay(date) <= options.day) {
        while (
          end < installments.length &&
          installments[end].amount === amount
        ) {
          end++;
        }
      }
      const count = end - index;
      const recurrence: RecurConfig = {
        frequency: 'monthly',
        start: date,
        patterns: [{ type: 'day', value: options.day }],
        endMode: 'after_n_occurrences',
        endOccurrences: count,
      };
      const conditions: RuleConditionEntity[] = [
        { op: 'is', field: 'date', value: count === 1 ? date : recurrence },
        { op: 'is', field: 'account', value: account },
        { op: 'is', field: 'amount', value: amount },
        // Without this condition any merchant could match a payee-less purchase.
        { op: 'is', field: 'payee', value: payee ?? null },
      ];
      const actions: RuleActionEntity[] = [];
      if (category) {
        actions.push({ op: 'set', field: 'category', value: category });
      }
      if (notes) {
        actions.push({ op: 'set', field: 'notes', value: notes });
      }
      await insertSchedule({
        schedule: { id: installmentId, posts_transaction: true },
        conditions,
        actions,
        nextDate: date,
      });
      index = end;
    }
  });
}

async function validatePurchase(transaction: TransactionEntity) {
  if (
    !transaction.id ||
    isTemporaryId(transaction.id) ||
    isPreviewId(transaction.id) ||
    !isInstallmentExpense(transaction)
  ) {
    throw new ValidationError('Installments require a new, simple expense');
  }
  const account = await db.getAccount(transaction.account);
  if (!account || account.tombstone || account.closed || account.offbudget) {
    throw new ValidationError('Installments require an open on-budget account');
  }
  if (transaction.payee) {
    const payee = await db.getPayee(transaction.payee);
    if (!payee || payee.tombstone || payee.transfer_acct) {
      throw new ValidationError('Invalid installment payee');
    }
  }
  if (transaction.category) {
    const category = await db.getCategory(transaction.category);
    if (!category || category.tombstone) {
      throw new ValidationError('Invalid installment category');
    }
  }
}
