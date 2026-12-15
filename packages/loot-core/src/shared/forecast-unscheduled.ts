import { getDaysInMonth } from 'date-fns';

import * as monthUtils from '#shared/months';
import type { TransactionEntity } from '#types/models';
import type {
  ForecastUnscheduledEstimateRequest,
  ResolvedForecastUnscheduledEstimate,
} from '#types/models/forecast';

type EstimateHistoryTransaction = Pick<
  TransactionEntity,
  'id' | 'amount' | 'date' | 'schedule' | 'parent_id' | 'starting_balance_flag'
>;

/** Drop unusable settings and keep amounts whole. */
export function normalizeUnscheduledEstimate(
  estimate: ForecastUnscheduledEstimateRequest | undefined,
): ForecastUnscheduledEstimateRequest | undefined {
  if (estimate?.mode === 'manual') {
    const monthlyAmount = Math.round(estimate.monthlyAmount);
    return Number.isFinite(monthlyAmount)
      ? { mode: 'manual', monthlyAmount }
      : undefined;
  }

  if (estimate?.mode === 'average') {
    const { startDate, endDate, conditions, conditionsOp } = estimate;
    if (
      typeof startDate !== 'string' ||
      typeof endDate !== 'string' ||
      !monthUtils.isValidYearMonthDay(startDate) ||
      !monthUtils.isValidYearMonthDay(endDate) ||
      startDate > endDate
    ) {
      return undefined;
    }
    return {
      mode: 'average',
      startDate,
      endDate,
      conditions: conditions ?? [],
      conditionsOp: conditionsOp ?? 'and',
    };
  }

  return undefined;
}

/** Count the months between two days; a partial month counts by its days. */
export function countMonthsInRange(startDate: string, endDate: string) {
  let months = 0;
  for (const month of monthUtils.rangeInclusive(startDate, endDate)) {
    const firstDay = monthUtils.firstDayOfMonth(month);
    const lastDay = monthUtils.lastDayOfMonth(month);
    const from = startDate > firstDay ? startDate : firstDay;
    const to = endDate < lastDay ? endDate : lastDay;
    months +=
      (monthUtils.differenceInCalendarDays(to, from) + 1) /
      getDaysInMonth(monthUtils.parseDate(firstDay));
  }
  return months;
}

/**
 * Resolve the monthly amount to project. An average estimate sums the
 * candidates not linked to a schedule within its range, clipped to the line's
 * history and to today, and divides by the months that range covers.
 */
export function resolveUnscheduledEstimate({
  estimate,
  historyTransactions,
  candidates,
  scheduleLinkedIds,
  today,
}: {
  estimate: ForecastUnscheduledEstimateRequest | undefined;
  /** All of the line's transactions; only used to find where history starts. */
  historyTransactions: Array<Pick<TransactionEntity, 'date'>>;
  /** Transactions that may count towards the average. */
  candidates: EstimateHistoryTransaction[];
  scheduleLinkedIds: ReadonlySet<string>;
  today: string;
}): ResolvedForecastUnscheduledEstimate | undefined {
  const normalized = normalizeUnscheduledEstimate(estimate);
  if (!normalized) {
    return undefined;
  }

  if (normalized.mode === 'manual') {
    return { monthlyAmount: normalized.monthlyAmount };
  }

  const earliestDate = historyTransactions.reduce<string | null>(
    (earliest, tx) =>
      earliest === null || tx.date < earliest ? tx.date : earliest,
    null,
  );
  const startDate =
    earliestDate !== null && earliestDate > normalized.startDate
      ? earliestDate
      : normalized.startDate;
  const endDate = normalized.endDate < today ? normalized.endDate : today;
  if (earliestDate === null || startDate > endDate) {
    return {
      monthlyAmount: 0,
      average: {
        startDate: normalized.startDate,
        endDate,
        months: 0,
        total: 0,
        transactionIds: [],
      },
    };
  }

  let total = 0;
  const transactionIds: string[] = [];
  for (const tx of candidates) {
    if (
      tx.date < startDate ||
      tx.date > endDate ||
      tx.starting_balance_flag ||
      tx.schedule ||
      scheduleLinkedIds.has(tx.id) ||
      (tx.parent_id != null && scheduleLinkedIds.has(tx.parent_id))
    ) {
      continue;
    }
    total += tx.amount;
    transactionIds.push(tx.id);
  }

  const months = countMonthsInRange(startDate, endDate);
  return {
    monthlyAmount: Math.round(total / months),
    average: { startDate, endDate, months, total, transactionIds },
  };
}

/**
 * Spread a monthly amount over each day from `firstDay` on. Every full month
 * receives exactly `monthlyAmount`; a partial month only its remaining days.
 */
export function spreadMonthlyAmount(
  monthlyAmount: number,
  days: string[],
  firstDay: string,
): Record<string, number> {
  const amountsByDay: Record<string, number> = {};
  if (monthlyAmount === 0) {
    return amountsByDay;
  }

  for (const day of days) {
    if (day < firstDay) {
      continue;
    }
    const daysInMonth = getDaysInMonth(monthUtils.parseDate(day));
    const dayOfMonth = monthUtils.getDay(day);
    // Difference of rounded cumulative shares keeps each month's sum exact.
    const amount =
      Math.round((monthlyAmount * dayOfMonth) / daysInMonth) -
      Math.round((monthlyAmount * (dayOfMonth - 1)) / daysInMonth);
    if (amount !== 0) {
      amountsByDay[day] = amount;
    }
  }

  return amountsByDay;
}
