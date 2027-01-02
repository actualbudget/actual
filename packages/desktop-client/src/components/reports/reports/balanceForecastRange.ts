import type { DateRangePreset } from '@actual-app/components/date-range-picker';
import * as monthUtils from '@actual-app/core/shared/months';
import type { BalanceForecastWidget } from '@actual-app/core/types/models';
import type { ForecastSource } from '@actual-app/core/types/models/forecast';

import {
  calculateTimeRange,
  getNextRange,
  getNextYearRange,
} from '#components/reports/reportRanges';

export function getForecastRangeFromToday(
  months: number,
  today = monthUtils.currentDay(),
): [string, string] {
  // The current month is included but not counted, so the range always ends
  // with a full month.
  const endMonth = monthUtils.addMonths(monthUtils.getMonth(today), months);
  return [today, monthUtils.lastDayOfMonth(endMonth)];
}

export function getForecastRangeMonths(start: string, end: string): number {
  return Math.max(0, monthUtils.differenceInCalendarMonths(end, start));
}

export function resolveBalanceForecastRange(
  meta?: BalanceForecastWidget['meta'],
  source: ForecastSource = meta?.source ?? 'schedules',
  today = monthUtils.currentDay(),
) {
  const currentMonth = monthUtils.getMonth(today);
  const monthsFromToday =
    source === 'schedules' &&
    meta?.monthsFromToday !== undefined &&
    Number.isInteger(meta.monthsFromToday) &&
    meta.monthsFromToday >= 0
      ? meta.monthsFromToday
      : undefined;

  const [start, end] =
    monthsFromToday !== undefined
      ? getForecastRangeFromToday(monthsFromToday, today)
      : calculateTimeRange(
          meta?.timeFrame ?? {
            start: meta?.startDate,
            end: meta?.endDate,
            mode: 'static',
          },
          {
            start: currentMonth,
            end: monthUtils.addMonths(currentMonth, 11),
            mode: 'static',
          },
        );

  return {
    start,
    end,
    monthsFromToday,
    // Keep the existing query behavior for fixed ranges and saved widgets.
    startDate:
      monthsFromToday !== undefined ? start : monthUtils.firstDayOfMonth(start),
    endDate:
      monthsFromToday !== undefined ? end : monthUtils.lastDayOfMonth(end),
  };
}

type BuildForecastPresetsOptions = {
  t: (text: string) => string;
  onSelectFromToday: (months: number) => void;
  onSelectMonths: (start: string, end: string) => void;
};

// Both modes end on the same month: day mode starts today, month mode with the
// current month.
export function buildForecastPresets({
  t,
  onSelectFromToday,
  onSelectMonths,
}: BuildForecastPresetsOptions): DateRangePreset[] {
  const [currentMonth, nextDecember] = getNextYearRange();

  return [
    { months: 3, label: t('Next 3 months') },
    { months: 6, label: t('Next 6 months') },
    {
      months: getForecastRangeMonths(currentMonth, nextDecember),
      label: t('Next year'),
    },
    // Schedules can repeat forever, so stop after two years.
    { months: 24, label: t('All future') },
  ].map(({ months, label }) => {
    const getMonthRange = (): [string, string] => {
      const [start, end] = getNextRange(months);
      return [start, end];
    };

    return {
      key: `next-${months}-months`,
      label,
      getRange: granularity =>
        granularity === 'month'
          ? getMonthRange()
          : getForecastRangeFromToday(months),
      onSelect: granularity =>
        granularity === 'month'
          ? onSelectMonths(...getMonthRange())
          : onSelectFromToday(months),
    };
  });
}
