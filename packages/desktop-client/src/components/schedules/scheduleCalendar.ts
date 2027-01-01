import * as monthUtils from '@actual-app/core/shared/months';
import {
  extractScheduleConds,
  getOccurrencesBetween,
  scheduleIsRecurring,
} from '@actual-app/core/shared/schedules';
import type {
  ScheduleStatuses,
  ScheduleStatusType,
} from '@actual-app/core/shared/schedules';
import type { ScheduleEntity } from '@actual-app/core/types/models';
import type { SyncedPrefs } from '@actual-app/core/types/prefs';

export type ScheduleCalendarEntry = {
  schedule: ScheduleEntity;
  status: ScheduleStatusType;
};

/** The days of every week that touches `month`, grouped by week. */
export function getCalendarWeeks(
  month: string,
  firstDayOfWeekIdx?: SyncedPrefs['firstDayOfWeekIdx'],
): string[][] {
  const lastDay = monthUtils.lastDayOfMonth(month);
  const weeks: string[][] = [];

  let weekStart = monthUtils.weekFromDate(
    monthUtils.firstDayOfMonth(month),
    firstDayOfWeekIdx,
  );
  while (weekStart <= lastDay) {
    weeks.push(
      monthUtils.dayRangeInclusive(weekStart, monthUtils.addDays(weekStart, 6)),
    );
    weekStart = monthUtils.addDays(weekStart, 7);
  }

  return weeks;
}

/**
 * Every open schedule's occurrences from `startDay` to `endDay` (inclusive),
 * by day. Occurrences before a schedule's next date are already handled, so
 * they are left out.
 */
export function getScheduleCalendarEntries(
  schedules: readonly ScheduleEntity[],
  statuses: ScheduleStatuses,
  startDay: string,
  endDay: string,
): Map<string, ScheduleCalendarEntry[]> {
  const entriesByDay = new Map<string, ScheduleCalendarEntry[]>();

  for (const schedule of schedules) {
    if (schedule.completed || !schedule.next_date) {
      continue;
    }

    const days = new Set([schedule.next_date]);
    const { date } = extractScheduleConds(schedule._conditions);
    if (scheduleIsRecurring(date) && schedule.next_date <= endDay) {
      const occurrences = getOccurrencesBetween(
        date,
        schedule.next_date > startDay ? schedule.next_date : startDay,
        monthUtils.addDays(endDay, 1),
      );
      occurrences.forEach(day => days.add(day));
    }

    for (const day of days) {
      if (day < startDay || day > endDay) {
        continue;
      }
      const entry = {
        schedule,
        status:
          day === schedule.next_date
            ? (statuses.get(schedule.id) ?? 'scheduled')
            : 'scheduled',
      } satisfies ScheduleCalendarEntry;
      entriesByDay.set(day, [...(entriesByDay.get(day) ?? []), entry]);
    }
  }

  return entriesByDay;
}
