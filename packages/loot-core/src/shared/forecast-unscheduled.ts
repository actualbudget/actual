import { getDaysInMonth } from 'date-fns';

import * as monthUtils from '#shared/months';
import type { TransactionEntity } from '#types/models';
import type {
  ForecastUnscheduledEstimate,
  ResolvedForecastUnscheduledEstimate,
} from '#types/models/forecast';

export const DEFAULT_LOOKBACK_MONTHS = 6;
export const MAX_LOOKBACK_MONTHS = 24;

type EstimateHistoryTransaction = Pick<
  TransactionEntity,
  'id' | 'amount' | 'date' | 'schedule' | 'parent_id' | 'starting_balance_flag'
>;

/** Drop unusable settings and keep amounts and month counts whole. */
export function normalizeUnscheduledEstimate(
  estimate: ForecastUnscheduledEstimate | undefined,
): ForecastUnscheduledEstimate | undefined {
  if (estimate?.mode === 'manual') {
    const monthlyAmount = Math.round(estimate.monthlyAmount);
    return Number.isFinite(monthlyAmount)
      ? { mode: 'manual', monthlyAmount }
      : undefined;
  }

  if (estimate?.mode === 'lookback') {
    const months = Math.round(estimate.months);
    return Number.isFinite(months)
      ? {
          mode: 'lookback',
          months: Math.min(MAX_LOOKBACK_MONTHS, Math.max(1, months)),
        }
      : undefined;
  }

  return undefined;
}

/**
 * Resolve the monthly amount to project. A look-back estimate averages the net
 * of transactions not linked to a schedule over the complete months before
 * `currentMonth`, starting no earlier than the first month with history.
 */
export function resolveUnscheduledEstimate({
  estimate,
  transactions,
  scheduleLinkedIds,
  currentMonth,
}: {
  estimate: ForecastUnscheduledEstimate | undefined;
  transactions: EstimateHistoryTransaction[];
  scheduleLinkedIds: ReadonlySet<string>;
  currentMonth: string;
}): ResolvedForecastUnscheduledEstimate | undefined {
  const normalized = normalizeUnscheduledEstimate(estimate);
  if (!normalized) {
    return undefined;
  }

  if (normalized.mode === 'manual') {
    return { monthlyAmount: normalized.monthlyAmount };
  }

  const toMonth = monthUtils.subMonths(currentMonth, 1);
  let fromMonth = monthUtils.subMonths(currentMonth, normalized.months);
  const earliestDate = transactions.reduce<string | null>(
    (earliest, tx) =>
      earliest === null || tx.date < earliest ? tx.date : earliest,
    null,
  );
  if (
    earliestDate === null ||
    monthUtils.monthFromDate(earliestDate) > toMonth
  ) {
    return {
      monthlyAmount: 0,
      lookback: { months: 0, fromMonth: currentMonth, toMonth },
    };
  }
  if (monthUtils.monthFromDate(earliestDate) > fromMonth) {
    fromMonth = monthUtils.monthFromDate(earliestDate);
  }

  const firstDay = monthUtils.firstDayOfMonth(fromMonth);
  const lastDay = monthUtils.lastDayOfMonth(toMonth);
  let total = 0;
  for (const tx of transactions) {
    if (
      tx.date < firstDay ||
      tx.date > lastDay ||
      tx.starting_balance_flag ||
      tx.schedule ||
      scheduleLinkedIds.has(tx.id) ||
      (tx.parent_id != null && scheduleLinkedIds.has(tx.parent_id))
    ) {
      continue;
    }
    total += tx.amount;
  }

  const months = monthUtils.rangeInclusive(fromMonth, toMonth).length;
  return {
    monthlyAmount: Math.round(total / months),
    lookback: { months, fromMonth, toMonth },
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
