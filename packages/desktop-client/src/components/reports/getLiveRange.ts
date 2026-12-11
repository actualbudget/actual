import * as monthUtils from '@actual-app/core/shared/months';
import type { TimeFrame } from '@actual-app/core/types/models';
import type { SyncedPrefs } from '@actual-app/core/types/prefs';
import { addYears } from 'date-fns';

import { ReportOptions } from './ReportOptions';
import { getSpecificRange, validateRange } from './reportRanges';

export function getLiveRange(
  cond: string,
  earliestTransaction: string,
  latestTransaction: string,
  includeCurrentInterval: boolean,
  firstDayOfWeekIdx?: SyncedPrefs['firstDayOfWeekIdx'],
  // The saved dates the rolling window is anchored to
  rollingWindow?: { start: string; end: string },
): [string, string, TimeFrame['mode']] {
  let dateStart = earliestTransaction;
  let dateEnd = latestTransaction;
  const rangeName = ReportOptions.dateRangeMap.get(cond);
  switch (rangeName) {
    case 'rollingWindow': {
      // Not clamped to the earliest transaction: the saved dates are the
      // anchor for the window, so clamping would shift it permanently.
      if (rollingWindow) {
        [dateStart, dateEnd] = rollDateWindow(
          rollingWindow.start,
          rollingWindow.end,
        );
      }
      break;
    }
    case 'yearToDate': {
      [dateStart, dateEnd] = validateRange(
        earliestTransaction,
        monthUtils.getYearStart(monthUtils.currentMonth()) + '-01',
        monthUtils.currentDay(),
      );
      break;
    }
    case 'lastMonth': {
      const prevMonth = monthUtils.subMonths(monthUtils.currentMonth(), 1);
      [dateStart, dateEnd] = validateRange(
        earliestTransaction,
        monthUtils.firstDayOfMonth(prevMonth),
        monthUtils.lastDayOfMonth(prevMonth),
      );
      break;
    }
    case 'lastYear': {
      [dateStart, dateEnd] = validateRange(
        earliestTransaction,
        monthUtils.getYearStart(
          monthUtils.prevYear(monthUtils.currentMonth()),
        ) + '-01',
        monthUtils.getYearEnd(monthUtils.prevYear(monthUtils.currentDate())) +
          '-31',
      );
      break;
    }
    case 'priorYearToDate': {
      [dateStart, dateEnd] = validateRange(
        earliestTransaction,
        monthUtils.getYearStart(
          monthUtils.prevYear(monthUtils.currentMonth()),
        ) + '-01',
        monthUtils.prevYear(monthUtils.currentDate(), 'yyyy-MM-dd'),
      );
      break;
    }
    case 'currentQuarter': {
      const quarterStart = monthUtils.getQuarterStart(
        monthUtils.currentMonth(),
      );
      const quarterEnd = monthUtils.getQuarterEnd(monthUtils.currentMonth());
      [dateStart, dateEnd] = validateRange(
        earliestTransaction,
        quarterStart + '-01',
        monthUtils.lastDayOfMonth(quarterEnd),
      );
      break;
    }
    case 'previousQuarter': {
      const prevQuarterMonth = monthUtils.prevQuarter(
        monthUtils.currentMonth(),
      );
      const quarterStart = monthUtils.getQuarterStart(prevQuarterMonth);
      const quarterEnd = monthUtils.getQuarterEnd(prevQuarterMonth);
      [dateStart, dateEnd] = validateRange(
        earliestTransaction,
        quarterStart + '-01',
        monthUtils.lastDayOfMonth(quarterEnd),
      );
      break;
    }
    case 'last30Days': {
      [dateStart, dateEnd] = validateRange(
        earliestTransaction,
        monthUtils.subDays(monthUtils.currentDay(), 29),
        monthUtils.currentDay(),
      );
      break;
    }
    case 'allTime': {
      dateStart = earliestTransaction;
      dateEnd = latestTransaction;
      break;
    }
    default:
      if (typeof rangeName === 'number') {
        [dateStart, dateEnd] = getSpecificRange(
          rangeName,
          ['This month', 'This week'].includes(cond)
            ? null
            : rangeName - (includeCurrentInterval ? 0 : 1),
          ReportOptions.dateRangeType.get(cond),
          firstDayOfWeekIdx,
        );
      } else {
        break;
      }
  }

  return [dateStart, dateEnd, 'sliding-window'];
}

// Moves the window by whole years so that it is the most recent occurrence
// that has already started, e.g. a 6 Apr - 5 Apr window viewed on 1 Jan 2017
// becomes 2016-04-06 - 2017-04-05.
export function rollDateWindow(start: string, end: string): [string, string] {
  const today = monthUtils.currentDay();
  const shift = (date: string, years: number) =>
    monthUtils.dayFromDate(addYears(monthUtils.parseDate(date), years));

  let years = Number(today.slice(0, 4)) - Number(start.slice(0, 4));
  if (shift(start, years) > today) {
    years -= 1;
  }

  return [shift(start, years), shift(end, years)];
}
