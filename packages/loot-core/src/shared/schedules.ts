// @ts-strict-ignore
import type { IRuleOptions } from '@rschedule/core';
import * as d from 'date-fns';

import { Condition } from '#server/rules';
import { RSchedule } from '#server/util/rschedule';
import type {
  RecurConfig,
  RuleActionEntity,
  RuleConditionEntity,
  ScheduleEntity,
  SetRuleActionEntity,
} from '#types/models';

import * as monthUtils from './months';
import { q } from './query';

export const DEFAULT_UPCOMING_SCHEDULE_DAYS = '7';

// Preset token values used by UI selects. Keep labels in the UI (i18n) but
// centralize the canonical preset tokens so all components share the same set.
export const UPCOMING_LENGTH_PRESET_VALUES = [
  '1',
  '7',
  '14',
  'oneMonth',
  'currentMonth',
] as const;

export type UpcomingLengthPresetValue =
  (typeof UPCOMING_LENGTH_PRESET_VALUES)[number];

export const UPCOMING_LENGTH_PRESET_LABELS: Record<
  UpcomingLengthPresetValue,
  string
> = {
  '1': '1 day',
  '7': '1 week',
  '14': '2 weeks',
  oneMonth: '1 month',
  currentMonth: 'End of the current month',
};

export const UPCOMING_LENGTH_PRESET_OPTIONS: {
  value: UpcomingLengthPresetValue;
  labelKey: string;
}[] = UPCOMING_LENGTH_PRESET_VALUES.map(v => ({
  value: v,
  labelKey: UPCOMING_LENGTH_PRESET_LABELS[v],
}));

export function isCustomUpcomingLength(value: string | null | undefined) {
  if (value == null) return false;
  return (
    (UPCOMING_LENGTH_PRESET_VALUES as readonly string[]).indexOf(value) === -1
  );
}

export function getStatus(
  nextDate: string,
  completed: boolean,
  hasTrans: boolean,
  upcomingLength: string = DEFAULT_UPCOMING_SCHEDULE_DAYS,
) {
  const upcomingDays = getUpcomingDays(upcomingLength);
  const today = monthUtils.currentDay();
  if (completed) {
    return 'completed';
  } else if (hasTrans) {
    return 'paid';
  } else if (nextDate === today) {
    return 'due';
  } else if (
    nextDate > today &&
    nextDate <= monthUtils.addDays(today, upcomingDays)
  ) {
    return 'upcoming';
  } else if (nextDate < today) {
    return 'missed';
  } else {
    return 'scheduled';
  }
}

export type ScheduleOccurrenceMatchInput = {
  posts_transaction?: boolean;
  _conditions?: RuleConditionEntity[];
};

/**
 * Lower bound for matching a posted transaction to a schedule occurrence date.
 *
 * Used by getHasTransactionsQuery for `next_date` (lower bound only). Forecast
 * occurrence dedup also applies an upper bound of `occurrenceDate`; see
 * isScheduleOccurrencePosted.
 */
export function getScheduleOccurrenceMatchStartDate(
  schedule: ScheduleOccurrenceMatchInput,
  occurrenceDate: string,
): string {
  const dateCond = schedule._conditions?.find(c => c.field === 'date');
  if (dateCond?.op === 'is') {
    return occurrenceDate;
  }
  if (schedule.posts_transaction) {
    return occurrenceDate;
  }
  const lookbackStart = monthUtils.subDays(occurrenceDate, 2);

  // A posted transaction may only cover the occurrence it belongs to. For a
  // recurring schedule with a prior occurrence inside the 2-day lookback
  // window (e.g. daily or every-2-days `isapprox`), an unclamped lookback lets
  // a transaction posted for that previous occurrence mark the current one as
  // paid, hiding it from the due/missed lists (#8558). Clamp the window to
  // start after the previous occurrence.
  if (
    dateCond &&
    typeof dateCond.value === 'object' &&
    dateCond.value !== null
  ) {
    try {
      const previousOccurrences = getOccurrencesBetween(
        dateCond,
        lookbackStart,
        occurrenceDate,
      );
      if (previousOccurrences.length > 0) {
        const previous = previousOccurrences.reduce((latest, day) =>
          day > latest ? day : latest,
        );
        const floor = monthUtils.addDays(previous, 1);
        if (floor > lookbackStart) {
          return floor;
        }
      }
    } catch {
      return lookbackStart;
    }
  }
  return lookbackStart;
}

export type PostedScheduleTransaction = {
  schedule?: string | null;
  date: string;
};

export function indexPostedScheduleTransactions(
  transactions: PostedScheduleTransaction[],
): Map<string, PostedScheduleTransaction[]> {
  const byScheduleId = new Map<string, PostedScheduleTransaction[]>();

  for (const transaction of transactions) {
    if (!transaction.schedule) {
      continue;
    }

    const existing = byScheduleId.get(transaction.schedule);
    if (existing) {
      existing.push(transaction);
    } else {
      byScheduleId.set(transaction.schedule, [transaction]);
    }
  }

  return byScheduleId;
}

export function isScheduleOccurrencePosted({
  schedule,
  scheduleId,
  occurrenceDate,
  postedTransactions,
}: {
  schedule: ScheduleOccurrenceMatchInput;
  scheduleId: string;
  occurrenceDate: string;
  postedTransactions: PostedScheduleTransaction[];
}): boolean {
  const matchStartDate = getScheduleOccurrenceMatchStartDate(
    schedule,
    occurrenceDate,
  );

  return postedTransactions.some(
    tx =>
      tx.schedule === scheduleId &&
      tx.date >= matchStartDate &&
      tx.date <= occurrenceDate,
  );
}

/**
 * Builds a query to check if each schedule already has a matching transaction.
 *
 * The date lower-bound varies:
 * - `dateCond.op === 'is'` (one-time or recurring): exact `next_date`, no lookback.
 * - `posts_transaction` (auto-posted recurring): exact `next_date`, since
 *   auto-posted dates are always precise. A lookback here would cause
 *   yesterday's transaction to falsely match today's occurrence.
 * - Otherwise (manual recurring with `isapprox`, etc.): 2-day lookback to catch
 *   early payments.
 */
export function getHasTransactionsQuery(schedules) {
  const filters = schedules.map(schedule => {
    return {
      $and: {
        schedule: schedule.id,
        date: {
          $gte: getScheduleOccurrenceMatchStartDate(
            schedule,
            schedule.next_date,
          ),
        },
      },
    };
  });

  const query = q('transactions')
    .options({ splits: 'all' })
    .orderBy({ date: 'desc' })
    .select(['schedule', 'date']);

  // An empty `$or` compiles away to no constraint at all (`WHERE 1`), which
  // would scan every transaction in the budget to answer a question about zero
  // schedules. Match nothing instead — `id` is a primary key and never null.
  if (filters.length === 0) {
    return query.filter({ id: null });
  }

  return query.filter({ $or: filters });
}

type ScheduleRuleOptions = IRuleOptions & {
  frequency: string;
  interval?: number;
  byHourOfDay?: number[];
  byDayOfMonth?: number[];
  byMonthOfYear?: number[];
};

function getShortMonthDayValues(config: RecurConfig): number[] {
  const patterns = config.patterns ?? [];
  const days = patterns.filter(p => p.type === 'day');

  if (days.length > 0) {
    return days.map(p => p.value);
  }

  if (patterns.length === 0) {
    const startDay = parseInt(monthUtils.format(config.start, 'd'), 10);
    return startDay >= 29 ? [startDay] : [];
  }

  return [];
}

function getShortMonthFallbackMonths(config: RecurConfig): number[] {
  const dayValues = getShortMonthDayValues(config);

  if (
    dayValues.length === 0 ||
    dayValues.includes(-1) ||
    (dayValues.length === 1 && dayValues[0] === 31) ||
    !dayValues.some(v => v >= 29)
  ) {
    return [];
  }

  const interval = config.interval || 1;
  const startMonth = parseInt(config.start.slice(5, 7), 10);
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const step = gcd(interval, 12);

  return [
    ...new Set(
      dayValues
        .filter(v => v >= 29)
        .flatMap(v => (v === 31 ? [2, 4, 6, 9, 11] : [2])),
    ),
  ]
    .sort((a, b) => a - b)
    .filter(m => (((m - startMonth) % step) + step) % step === 0);
}

export function hasShortMonthFallback(config: RecurConfig): boolean {
  return getShortMonthFallbackMonths(config).length > 0;
}

// `count` is applied per rule by rschedule, so a schedule made of several
// rules (e.g. the short-month fallback pair) would count occurrences once per
// rule. Bound the rules with the date of the nth occurrence of the combined,
// deduplicated stream instead. rschedule's `end` is inclusive, so the nth
// occurrence itself stays part of the schedule.
function withCombinedOccurrenceEnd(
  config,
  rules: ScheduleRuleOptions[],
): ScheduleRuleOptions[] {
  const schedule = new RSchedule({
    rrules: rules.map(rule => ({ ...rule, count: undefined })),
  });

  const occurrences = schedule
    .occurrences({
      start: monthUtils.parseDate(config.start),
      take: config.endOccurrences,
    })
    .toArray();

  const end = occurrences[occurrences.length - 1]?.date;
  if (!end) {
    return rules;
  }

  return rules.map(rule => ({ ...rule, count: undefined, end }));
}

export function recurConfigToRSchedule(config) {
  const base: ScheduleRuleOptions = {
    start: monthUtils.parseDate(config.start),
    frequency: config.frequency.toUpperCase(),
    byHourOfDay: [12],
  };

  if (config.interval) {
    base.interval = config.interval;
  }

  switch (config.endMode) {
    case 'after_n_occurrences':
      base.count = config.endOccurrences;
      break;
    case 'on_date':
      base.end = monthUtils.parseDate(config.endDate);
      break;
    default:
      break;
  }

  const abbrevDay = name => name.slice(0, 2).toUpperCase();

  switch (config.frequency) {
    case 'daily':
      // Nothing to do
      return [base];
    case 'weekly':
      // Nothing to do
      return [base];
    case 'monthly': {
      const patterns = config.patterns ?? [];
      const days = patterns.filter(p => p.type === 'day');
      const dayNames = patterns.filter(p => p.type !== 'day');

      let dayValues: number[] = [];
      if (days.length > 0) {
        dayValues = days.map(p => p.value);
      } else if (patterns.length === 0) {
        const startDay = parseInt(monthUtils.format(config.start, 'd'), 10);
        if (startDay <= 28) {
          // Nothing to do
          return [base];
        }
        dayValues = [startDay];
      }

      let dayRules: ScheduleRuleOptions[] = [];

      if (dayValues.length > 0) {
        const dayRule: ScheduleRuleOptions = {
          ...base,
          byDayOfMonth: dayValues,
        };

        if (dayValues.includes(-1)) {
          dayRules = [dayRule];
        } else if (dayValues.length === 1 && dayValues[0] === 31) {
          dayRules = [{ ...base, byDayOfMonth: [31, -1] }];
        } else if (dayValues.some(v => v >= 29)) {
          const fallbackMonths = getShortMonthFallbackMonths(config);

          if (fallbackMonths.length > 0) {
            dayRules = [
              dayRule,
              {
                ...base,
                byMonthOfYear: fallbackMonths,
                byDayOfMonth: [-1],
              },
            ];
          } else {
            dayRules = [dayRule];
          }
        } else {
          dayRules = [dayRule];
        }
      }

      const rules = [
        ...dayRules,
        dayNames.length > 0 && {
          ...base,
          byDayOfWeek: dayNames.map(p => [abbrevDay(p.type), p.value]),
        },
      ].filter(Boolean);

      if (config.endMode === 'after_n_occurrences' && rules.length > 1) {
        return withCombinedOccurrenceEnd(config, rules);
      }

      return rules;
    }
    case 'yearly': {
      const startMonth = parseInt(config.start.slice(5, 7), 10);
      const startDay = parseInt(config.start.slice(8, 10), 10);

      if (startMonth !== 2 || startDay !== 29) {
        return [base];
      }

      const rules: ScheduleRuleOptions[] = [
        base,
        { ...base, byMonthOfYear: [2], byDayOfMonth: [-1] },
      ];

      if (config.endMode === 'after_n_occurrences') {
        return withCombinedOccurrenceEnd(config, rules);
      }

      return rules;
    }
    default:
      throw new Error('Invalid recurring date config');
  }
}

export function extractScheduleConds(conditions) {
  return {
    payee:
      conditions.find(cond => cond.op === 'is' && cond.field === 'payee') ||
      conditions.find(
        cond => cond.op === 'is' && cond.field === 'description',
      ) ||
      null,
    account:
      conditions.find(cond => cond.op === 'is' && cond.field === 'account') ||
      conditions.find(cond => cond.op === 'is' && cond.field === 'acct') ||
      null,
    amount:
      conditions.find(
        cond =>
          (cond.op === 'is' ||
            cond.op === 'isapprox' ||
            cond.op === 'isbetween') &&
          cond.field === 'amount',
      ) || null,
    date:
      conditions.find(
        cond =>
          (cond.op === 'is' || cond.op === 'isapprox') && cond.field === 'date',
      ) || null,
  };
}

// A schedule's category is not a condition: it is a plain `set category`
// action on its rule, applied to the whole transaction. Templated, formula
// and split actions are rule customizations, so they are not the schedule's
// category.
export function isScheduleCategoryAction(
  action: RuleActionEntity,
): action is SetRuleActionEntity {
  return (
    action.op === 'set' &&
    action.field === 'category' &&
    !action.options?.template &&
    !action.options?.formula &&
    !action.options?.splitIndex
  );
}

// Whether the schedule's single category stands for everything its rule does
// with the category. A rule that splits moves the category onto its splits,
// and one with several or templated category actions has no single value, so
// those are left to "Edit as rule".
export function isScheduleCategoryEditable(
  actions: RuleActionEntity[] | null | undefined,
): boolean {
  if (!actions) {
    return true;
  }
  // The same test the rule engine uses to decide whether a rule splits
  const splits = actions.some(
    action =>
      action.op === 'set-split-amount' ||
      ('options' in action && (action.options?.splitIndex ?? 0) > 0),
  );
  const categoryActions = actions.filter(
    action => action.op === 'set' && action.field === 'category',
  );
  return (
    !splits &&
    categoryActions.length <= 1 &&
    categoryActions.every(isScheduleCategoryAction)
  );
}

// The schedule's category, or null when it has none or the rule sets it in a
// way a single category cannot show (see `isScheduleCategoryEditable`).
export function getScheduleCategory(
  actions: RuleActionEntity[] | null | undefined,
): string | null {
  if (!isScheduleCategoryEditable(actions)) {
    return null;
  }
  const action = actions?.find(isScheduleCategoryAction);
  return typeof action?.value === 'string' && action.value
    ? action.value
    : null;
}

export function getNextDate(
  dateCond,
  start = new Date(monthUtils.currentDay()),
  noSkipWeekend = false,
): string | null {
  start = d.startOfDay(start);

  const cond = new Condition(dateCond.op, 'date', dateCond.value, null);
  const value = cond.getValue();

  if (value.type === 'date') {
    return value.date;
  } else if (value.type === 'recur') {
    let dates = value.schedule.occurrences({ start, take: 1 }).toArray();

    if (dates.length === 0) {
      // Could be a schedule with limited occurrences, so we try to
      // find the last occurrence
      dates = value.schedule.occurrences({ reverse: true, take: 1 }).toArray();
    }

    if (dates.length > 0) {
      let date = dates[0].date;
      if (value.schedule.data.skipWeekend && !noSkipWeekend) {
        date = getDateWithSkippedWeekend(
          date,
          value.schedule.data.weekendSolve,
        );
      }
      return monthUtils.dayFromDate(date);
    }
  }
  return null;
}

const MAX_ADVANCE_ATTEMPTS = 7;

export function getNextDateAfter(dateCond, afterDate: string): string | null {
  let start = d.subDays(monthUtils.parseDate(afterDate), 1);

  for (let attempt = 0; attempt < MAX_ADVANCE_ATTEMPTS; attempt++) {
    const occurrence = getNextDate(dateCond, start, true);
    if (occurrence == null || occurrence < monthUtils.dayFromDate(start)) {
      return null;
    }

    const nextDate = getNextDate(dateCond, start);
    if (nextDate != null && nextDate > afterDate) {
      return nextDate;
    }

    start = d.addDays(monthUtils.parseDate(occurrence), 1);
  }

  return null;
}

export function getDateWithSkippedWeekend(
  date: Date,
  solveMode: 'after' | 'before',
) {
  if (d.isWeekend(date)) {
    if (solveMode === 'after') {
      return d.nextMonday(date);
    } else if (solveMode === 'before') {
      return d.previousFriday(date);
    } else {
      throw new Error('Unknown weekend solve mode, this should not happen!');
    }
  }
  return date;
}

export function getScheduledAmount(
  amount: number | { num1: number; num2: number },
  inverse: boolean = false,
): number {
  // this check is temporary, and required at the moment as a schedule rule
  // allows the amount condition to be deleted which causes a crash
  if (amount == null) return 0;

  if (typeof amount === 'number') {
    return inverse ? -amount : amount;
  }
  const avg = (amount.num1 + amount.num2) / 2;
  return inverse ? -Math.round(avg) : Math.round(avg);
}

export function getUpcomingDays(
  upcomingLength = DEFAULT_UPCOMING_SCHEDULE_DAYS,
  today = monthUtils.currentDay(), // for testability
): number {
  const month = monthUtils.getMonth(today);

  switch (upcomingLength) {
    case 'currentMonth': {
      const day = monthUtils.getDay(today);
      const end = monthUtils.getDay(monthUtils.getMonthEnd(today));
      return end - day;
    }
    case 'oneMonth': {
      return monthUtils.differenceInCalendarDays(
        monthUtils.nextMonth(month),
        month,
      );
    }
    default:
      if (upcomingLength.includes('-')) {
        const [num, unit] = upcomingLength.split('-');
        const value = Math.max(1, parseInt(num, 10));
        switch (unit) {
          case 'day':
            return value;
          case 'week':
            return value * 7;
          case 'month':
            const future = monthUtils.addMonths(today, value);
            return monthUtils.differenceInCalendarDays(future, month) + 1;
          case 'year':
            const futureYear = monthUtils.addMonths(today, value * 12);
            return monthUtils.differenceInCalendarDays(futureYear, month) + 1;
          default:
            return 7;
        }
      }
      return parseInt(upcomingLength, 10);
  }
}

export function scheduleIsRecurring(dateCond: Condition | null) {
  if (!dateCond) {
    return false;
  }
  const cond = new Condition(dateCond.op, 'date', dateCond.value, null);
  const value = cond.getValue();

  return value.type === 'recur';
}

// Two independent effects can put a raw occurrence "in reach" of
// [startDay, endDay) even though its raw timestamp falls outside the exact,
// unpadded window — so the raw-date query below must be padded on both ends
// to compensate for both:
//   1. Weekend adjustment (getDateWithSkippedWeekend) shifts a raw
//      occurrence by at most 2 days (Saturday -> Monday for 'after',
//      Sunday -> Friday for 'before').
//   2. recurConfigToRSchedule hardcodes `byHourOfDay: [12]`, so every raw
//      occurrence is timestamped at *noon*, while queryStart/queryEnd below
//      are computed with `d.startOfDay` (*midnight*). A raw occurrence
//      dated exactly on endDay therefore has a timestamp (noon) that is
//      *after* an unpadded, midnight-aligned queryEnd, and would be missed
//      by the range query even before any weekend shift is considered.
// Combined, the minimum integer number of days needed is 3 (2 days of
// weekend shift, plus rounding the extra half-day from the noon offset up
// to a full day) — pad by exactly that much.
const WEEKEND_SHIFT_PAD_DAYS = 3;

// Same output as monthUtils.dayFromDate for a Date, without date-fns
// format: over a multi-year window a daily schedule has thousands of
// occurrences, and formatting them dominated the cost of this function.
function formatOccurrenceDay(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getOccurrencesBetween(
  dateCond,
  startDay: string,
  endDay: string,
): string[] {
  const cond = new Condition(dateCond.op, 'date', dateCond.value, null);
  const value = cond.getValue();

  if (value.type !== 'recur') {
    const singleDate =
      typeof dateCond.value === 'string' ? dateCond.value : null;
    if (singleDate && singleDate >= startDay && singleDate < endDay) {
      return [singleDate];
    }
    return [];
  }

  // Build the recurrence schedule once — parsing a recurrence rule into an
  // RSchedule is the dominant cost for sub-monthly schedules over a
  // multi-year window when done per-occurrence (see task-6-brief.md for the
  // measured numbers). Pull the whole padded range in a single pass instead
  // of repeatedly probing one occurrence at a time.
  const schedule = value.schedule;

  const queryStart = d.startOfDay(
    monthUtils.parseDate(monthUtils.addDays(startDay, -WEEKEND_SHIFT_PAD_DAYS)),
  );
  const queryEnd = d.startOfDay(
    monthUtils.parseDate(monthUtils.addDays(endDay, WEEKEND_SHIFT_PAD_DAYS)),
  );

  const rawDates = schedule
    .occurrences({ start: queryStart, end: queryEnd })
    .toArray()
    .map(occurrence => formatOccurrenceDay(occurrence.date));

  if (!schedule.data.skipWeekend) {
    return rawDates.filter(dt => dt >= startDay && dt < endDay);
  }

  const dates: string[] = [];
  for (const rawDate of rawDates) {
    const adjustedDate = formatOccurrenceDay(
      getDateWithSkippedWeekend(
        monthUtils.parseDate(rawDate),
        schedule.data.weekendSolve,
      ),
    );
    if (adjustedDate >= startDay && adjustedDate < endDay) {
      dates.push(adjustedDate);
    }
  }
  return dates;
}

export type ScheduleStatusType = ReturnType<typeof getStatus>;
export type ScheduleStatuses = Map<ScheduleEntity['id'], ScheduleStatusType>;

export function isForPreview(
  schedule: ScheduleEntity,
  statuses: ScheduleStatuses,
) {
  const status = statuses.get(schedule.id);
  return (
    !schedule.completed &&
    ['due', 'upcoming', 'missed', 'paid'].includes(status!)
  );
}

export function computeSchedulePreviewTransactions(
  schedules: readonly ScheduleEntity[],
  statuses: ScheduleStatuses,
  upcomingLength?: string,
  filter?: (schedule: ScheduleEntity) => boolean,
) {
  const schedulesForPreview = schedules
    .filter(s => isForPreview(s, statuses))
    .filter(filter ? filter : () => true);

  const today = d.startOfDay(monthUtils.parseDate(monthUtils.currentDay()));

  return schedulesForPreview
    .flatMap(schedule => {
      const effectiveUpcomingLength =
        schedule.custom_upcoming_length ?? upcomingLength;
      const upcomingPeriodEnd = d.startOfDay(
        monthUtils.parseDate(
          monthUtils.addDays(today, getUpcomingDays(effectiveUpcomingLength)),
        ),
      );

      const { date: dateConditions } = extractScheduleConds(
        schedule._conditions,
      );

      const status = statuses.get(schedule.id);
      const isRecurring = scheduleIsRecurring(dateConditions);

      const dates = [schedule.next_date];
      if (isRecurring) {
        const day = d.startOfDay(monthUtils.parseDate(schedule.next_date));
        // getOccurrencesBetween's range is [startDay, endDay) — endDay
        // exclusive — but upcomingPeriodEnd is meant to be an inclusive
        // boundary (an occurrence landing exactly on it should be included),
        // so pass the day after it.
        const occurrences = getOccurrencesBetween(
          dateConditions,
          monthUtils.dayFromDate(day),
          monthUtils.dayFromDate(monthUtils.addDays(upcomingPeriodEnd, 1)),
        );
        for (const occurrence of occurrences) {
          if (!dates.includes(occurrence)) dates.push(occurrence);
        }
      }

      if (status === 'paid') {
        dates.shift();
      }

      return dates.map(date => ({
        id: 'preview/' + schedule.id + `/${date}`,
        payee: schedule._payee,
        account: schedule._account,
        amount: getScheduledAmount(schedule._amount),
        date,
        schedule: schedule.id,
        forceUpcoming:
          (date !== schedule.next_date || status === 'paid') &&
          date >= monthUtils.currentDay(),
      }));
    })
    .sort(
      (a, b) =>
        monthUtils.parseDate(b.date).getTime() -
          monthUtils.parseDate(a.date).getTime() || a.amount - b.amount,
    );
}
