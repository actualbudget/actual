import { format } from 'date-fns';

import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { runRules } from '#server/transactions/transaction-rules';
import * as monthUtils from '#shared/months';
import { q } from '#shared/query';
import {
  extractScheduleConds,
  getNextDate,
  getScheduledAmount,
  indexPostedScheduleTransactions,
  isScheduleOccurrencePosted,
} from '#shared/schedules';
import type { PostedScheduleTransaction } from '#shared/schedules';
import { makeChild } from '#shared/transactions';
import type { RuleConditionEntity, TransactionEntity } from '#types/models';
import type { RecurConfig } from '#types/models/schedule';

import type {
  AccountWithComputedBalance,
  DbAccountForRules,
} from './forecast-accounts';
import { enrichForecastFilterObjects } from './forecast-filters';
import type { ForecastFilterObject } from './forecast-filters';

/** Synthetic account for schedules with no account; combined forecast only when explicitly included. */
export const FORECAST_UNASSIGNED_ACCOUNT_ID = '__unassigned_schedule__';

type ScheduleDataBase = {
  id: string;
  name: string | null;
  next_date: string;
  rule?: string | null;
  posts_transaction: boolean;
  _conditions: RuleConditionEntity[];
  _payee: string | null;
  _account: string;
  _amount: number;
};

export type ScheduleData =
  | (ScheduleDataBase & { _date: string })
  | (ScheduleDataBase & { _date: RecurConfig });

type RawScheduleData = {
  id: string;
  name: string | null;
  next_date: string;
  rule?: string | null;
  posts_transaction?: boolean;
  _payee?: string | null;
  _account?: string | null;
  _amount?: number | { num1: number; num2: number } | null;
  _date?: string | RecurConfig | null;
  _conditions?: RuleConditionEntity[];
};

type TransferPayee = {
  id: string;
  name: string;
  transfer_acct: string | null;
};

export type ForecastScheduleOccurrence = {
  transaction: TransactionEntity;
  filterObject: ForecastFilterObject;
  amount: number;
  payee: string;
  scheduleId: string;
  scheduleName: string;
  occurrenceDate: string;
};

async function getSchedules() {
  const filter: Record<string, unknown> = {
    tombstone: false,
    completed: false,
  };

  const result = await aqlQuery(q('schedules').filter(filter).select('*'));
  return result.data as RawScheduleData[];
}

export function normalizeSchedule(
  schedule: RawScheduleData,
): ScheduleData | null {
  const conditions = extractScheduleConds(schedule._conditions || []);
  const accountId =
    schedule._account ??
    (conditions.account?.value as string | undefined) ??
    FORECAST_UNASSIGNED_ACCOUNT_ID;
  const amountValue = schedule._amount ?? conditions.amount?.value;
  const dateValue = schedule._date ?? conditions.date?.value;

  if (amountValue == null || dateValue == null) {
    return null;
  }

  return {
    id: schedule.id,
    name: schedule.name,
    next_date: schedule.next_date,
    rule: schedule.rule,
    posts_transaction: schedule.posts_transaction ?? false,
    _conditions: schedule._conditions ?? [],
    _payee: schedule._payee ?? conditions.payee?.value ?? null,
    _account: accountId,
    _amount: getScheduledAmount(amountValue),
    _date: dateValue,
  };
}

export async function getNormalizedSchedules() {
  const rawSchedules = await getSchedules();

  return rawSchedules.flatMap(schedule => {
    const normalizedSchedule = normalizeSchedule(schedule);
    return normalizedSchedule ? [normalizedSchedule] : [];
  });
}

export async function getPostedScheduleTransactions(schedules: ScheduleData[]) {
  if (schedules.length === 0) {
    return [];
  }
  // Posting is independent of the report filters or which transfer leg is visible.
  // Include split parents because they can hold the schedule link.
  const { data } = await aqlQuery(
    q('transactions')
      .filter({
        tombstone: false,
        schedule: { $oneof: schedules.map(schedule => schedule.id) },
      })
      .select(['schedule', 'date'])
      .options({ splits: 'all' }),
  );
  return data;
}

async function getTransferPayeesByAccountIds(accountIds: string[]) {
  if (accountIds.length === 0) {
    return new Map<string, TransferPayee>();
  }

  const { data: payees } = await aqlQuery(
    q('payees')
      .filter({ transfer_acct: { $oneof: accountIds } })
      .select(['id', 'name', 'transfer_acct']),
  );

  return new Map(
    (payees as TransferPayee[])
      .filter(
        (payee): payee is TransferPayee & { transfer_acct: string } =>
          payee.transfer_acct != null,
      )
      .map(payee => [payee.transfer_acct, payee]),
  );
}

export function getFutureOccurrenceDates(
  schedule: ScheduleData,
  endDate: Date,
) {
  if (typeof schedule._date === 'string') {
    const singleDate = monthUtils.parseDate(schedule._date);
    return singleDate <= endDate ? [format(singleDate, 'yyyy-MM-dd')] : [];
  }

  const dateCondition = { op: 'is', field: 'date', value: schedule._date };
  const maxIterations = 10_000;
  const dates = [schedule.next_date];
  const seenDates = new Set(dates);
  let day = monthUtils.parseDate(schedule.next_date);
  let iterations = 0;

  while (day <= endDate && iterations < maxIterations) {
    iterations++;
    const nextDate = getNextDate(dateCondition, day);
    const parsedNextDate =
      nextDate != null ? monthUtils.parseDate(nextDate) : null;

    if (!nextDate || !parsedNextDate || parsedNextDate > endDate) {
      break;
    }

    if (seenDates.has(nextDate)) {
      day = monthUtils.parseDate(monthUtils.addDays(day, 1));
      continue;
    }

    dates.push(nextDate);
    seenDates.add(nextDate);
    day = monthUtils.parseDate(monthUtils.addDays(nextDate, 1));
  }

  return dates;
}

export async function buildFutureScheduleOccurrences(
  schedules: ScheduleData[],
  endDateObj: Date,
  accountsById: Map<string, AccountWithComputedBalance>,
  ruleAccountsById: Map<string, DbAccountForRules>,
  postedTransactions: PostedScheduleTransaction[],
) {
  const postedByScheduleId =
    indexPostedScheduleTransactions(postedTransactions);
  const transferPayeesByAccountId = await getTransferPayeesByAccountIds([
    ...ruleAccountsById.keys(),
  ]);
  const payeesById = new Map<string, Awaited<ReturnType<typeof db.getPayee>>>();
  const simulatedTransactions: TransactionEntity[] = [];
  const occurrences: Array<{
    accountId: string;
    transactionId: string;
    amount: number;
    scheduleId: string;
    scheduleName: string;
    occurrenceDate: string;
  }> = [];

  for (const schedule of schedules) {
    const scheduleName = schedule.name ?? '';

    for (const date of getFutureOccurrenceDates(schedule, endDateObj)) {
      if (
        isScheduleOccurrencePosted({
          schedule,
          scheduleId: schedule.id,
          occurrenceDate: date,
          postedTransactions: postedByScheduleId.get(schedule.id) ?? [],
        })
      ) {
        continue;
      }

      const baseTransaction: TransactionEntity = {
        id: `forecast-${schedule.id}-${date}`,
        account: schedule._account,
        amount: schedule._amount,
        payee: schedule._payee,
        date,
        schedule: schedule.id,
        cleared: false,
      };
      const scheduledTransaction = await runRules(
        baseTransaction,
        ruleAccountsById,
      );
      // Like recorded splits, count the children instead of the parent. Each
      // child can have its own category or be a transfer to another account.
      const sourceTransactions: TransactionEntity[] = scheduledTransaction
        .subtransactions?.length
        ? scheduledTransaction.subtransactions.map(part =>
            // Posting also takes the date and account from the final parent
            makeChild(scheduledTransaction, part),
          )
        : [scheduledTransaction];

      for (const sourceTransaction of sourceTransactions) {
        const sourceAccount = ruleAccountsById.get(sourceTransaction.account);
        // Posting never keeps a category in an off-budget account
        if (sourceAccount?.offbudget) {
          sourceTransaction.category = undefined;
        }

        simulatedTransactions.push(sourceTransaction);
        occurrences.push({
          accountId: sourceTransaction.account,
          transactionId: sourceTransaction.id,
          amount: sourceTransaction.amount,
          scheduleId: schedule.id,
          scheduleName,
          occurrenceDate: date,
        });

        if (sourceTransaction.account === FORECAST_UNASSIGNED_ACCOUNT_ID) {
          continue;
        }

        let transferPayee = null;
        if (sourceTransaction.payee != null) {
          if (payeesById.has(sourceTransaction.payee)) {
            transferPayee = payeesById.get(sourceTransaction.payee) ?? null;
          } else {
            transferPayee = await db.getPayee(sourceTransaction.payee);
            payeesById.set(sourceTransaction.payee, transferPayee);
          }
        }
        const transferAccountId = transferPayee?.transfer_acct;

        if (
          !transferAccountId ||
          transferAccountId === sourceTransaction.account
        ) {
          continue;
        }

        const reverseTransferPayee = transferPayeesByAccountId.get(
          sourceTransaction.account,
        );
        const transfer = {
          id: `${sourceTransaction.id}-transfer`,
          account: transferAccountId,
          amount: -sourceTransaction.amount,
          payee: reverseTransferPayee?.id ?? null,
          date: sourceTransaction.date,
          transfer_id: sourceTransaction.id,
          notes: sourceTransaction.notes ?? null,
          schedule: sourceTransaction.schedule,
          cleared: false,
        };
        // Posting a transfer only keeps these fields from the rules
        const {
          notes,
          cleared,
          schedule: ruleSchedule,
        } = await runRules(transfer, ruleAccountsById);
        const transferTransaction: TransactionEntity = {
          ...transfer,
          notes,
          cleared,
          schedule: ruleSchedule ?? transfer.schedule,
        };

        // The report may not include both accounts
        const transferAccount = ruleAccountsById.get(transferAccountId);
        const shouldClearCategory =
          sourceAccount != null &&
          transferAccount != null &&
          sourceAccount.offbudget === transferAccount.offbudget;

        if (shouldClearCategory) {
          sourceTransaction.category = undefined;
        }

        sourceTransaction.transfer_id = transferTransaction.id;
        simulatedTransactions.push(transferTransaction);
        occurrences.push({
          accountId: transferTransaction.account,
          transactionId: transferTransaction.id,
          amount: transferTransaction.amount,
          scheduleId: schedule.id,
          scheduleName,
          occurrenceDate: date,
        });
      }
    }
  }

  const filterObjectsByTransactionId = await enrichForecastFilterObjects(
    simulatedTransactions,
    accountsById,
  );
  const transactionsById = new Map(
    simulatedTransactions.map(transaction => [transaction.id, transaction]),
  );

  return occurrences.map(occurrence => {
    const filterObject = filterObjectsByTransactionId.get(
      occurrence.transactionId,
    );
    const transaction = transactionsById.get(occurrence.transactionId);

    if (!filterObject || !transaction) {
      throw new Error('Missing simulated forecast transaction data');
    }

    return {
      transaction,
      filterObject,
      amount: occurrence.amount,
      payee: filterObject.payee?.name ?? occurrence.scheduleName,
      scheduleId: occurrence.scheduleId,
      scheduleName: occurrence.scheduleName,
      occurrenceDate: occurrence.occurrenceDate,
    } satisfies ForecastScheduleOccurrence;
  });
}
