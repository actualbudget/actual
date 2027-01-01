import type { DateRangePreset } from '@actual-app/components/date-range-picker';
import * as monthUtils from '@actual-app/core/shared/months';
import type { BalanceForecastWidget } from '@actual-app/core/types/models';
import type { ForecastSource } from '@actual-app/core/types/models/forecast';

import {
  calculateTimeRange,
  getCurrentYearRange,
  getNextRange,
} from '#components/reports/reportRanges';

type MonthsFromToday = NonNullable<
  NonNullable<BalanceForecastWidget['meta']>['monthsFromToday']
>;

export function getForecastRangeFromToday(
  months: MonthsFromToday,
  today = monthUtils.currentDay(),
): [string, string] {
  // The current month is included but not counted, so the range always ends
  // with a full month.
  const currentMonth = monthUtils.getMonth(today);
  const endMonth =
    months === 'current-year'
      ? monthUtils.getYearEnd(currentMonth)
      : monthUtils.addMonths(currentMonth, months);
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
    (meta.monthsFromToday === 'current-year' ||
      (Number.isInteger(meta.monthsFromToday) && meta.monthsFromToday >= 0))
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
  onSelectFromToday: (months: MonthsFromToday) => void;
  onSelectMonths: (start: string, end: string) => void;
};

// Both modes end on the same month: day mode starts today, month mode with the
// current month.
export function buildForecastPresets({
  t,
  onSelectFromToday,
  onSelectMonths,
}: BuildForecastPresetsOptions): DateRangePreset[] {
  const presets: Array<{
    key: string;
    months: MonthsFromToday;
    label: string;
  }> = [
    { key: 'next-3-months', months: 3, label: t('Next 3 months') },
    { key: 'next-6-months', months: 6, label: t('Next 6 months') },
    { key: 'next-12-months', months: 12, label: t('Next 12 months') },
    { key: 'next-24-months', months: 24, label: t('Next 24 months') },
    { key: 'current-year', months: 'current-year', label: t('Current year') },
  ];

  return presets.map(({ key, months, label }) => {
    const getMonthRange = (): [string, string] => {
      const [start, end] =
        months === 'current-year'
          ? getCurrentYearRange()
          : getNextRange(months);
      return [start, end];
    };

    return {
      key,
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
