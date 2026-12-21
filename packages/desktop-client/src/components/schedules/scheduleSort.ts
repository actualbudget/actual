import { getScheduleCategory } from '@actual-app/core/shared/schedules';
import type { ScheduleEntity } from '@actual-app/core/types/models';

const SORT_COLUMNS = ['name', 'payee', 'account', 'category', 'date'] as const;

export type ScheduleSortColumn = (typeof SORT_COLUMNS)[number];
export type ScheduleSortDirection = 'asc' | 'desc';
export type ScheduleSort = {
  column: ScheduleSortColumn;
  direction: ScheduleSortDirection;
};

export const DEFAULT_SCHEDULE_SORT: ScheduleSort = {
  column: 'date',
  direction: 'asc',
};

/** Reads the stored `schedules.sort` pref, falling back to the default. */
export function parseScheduleSort(value: string | undefined): ScheduleSort {
  const [column, direction] = (value ?? '').split(':');
  const sortColumn = SORT_COLUMNS.find(c => c === column);
  if (sortColumn && (direction === 'asc' || direction === 'desc')) {
    return { column: sortColumn, direction };
  }
  return DEFAULT_SCHEDULE_SORT;
}

export function serializeScheduleSort(sort: ScheduleSort): string {
  return `${sort.column}:${sort.direction}`;
}

/**
 * The sort after a click on a column header: a new column starts ascending,
 * and clicking the sorted column again flips its direction.
 */
export function nextScheduleSort(
  current: ScheduleSort,
  column: ScheduleSortColumn,
): ScheduleSort {
  if (current.column !== column) {
    return { column, direction: 'asc' };
  }
  return {
    column,
    direction: current.direction === 'asc' ? 'desc' : 'asc',
  };
}

const nameCollator = new Intl.Collator(undefined, {
  sensitivity: 'base',
  numeric: true,
});

/** Looks up the payee, account and category names the table shows. */
export type ScheduleNameLookup = {
  payeeName: (id: ScheduleEntity['_payee']) => string | undefined;
  accountName: (id: ScheduleEntity['_account']) => string | undefined;
  categoryName: (id: string | null) => string | undefined;
};

function sortValue(
  schedule: ScheduleEntity,
  column: ScheduleSortColumn,
  names: ScheduleNameLookup,
): string | undefined {
  switch (column) {
    case 'name':
      return schedule.name;
    case 'payee':
      return names.payeeName(schedule._payee);
    case 'account':
      return names.accountName(schedule._account);
    case 'category':
      return names.categoryName(getScheduleCategory(schedule._actions));
    case 'date':
      return schedule.next_date;
    default:
      throw new Error(`Unknown schedule sort column: ${String(column)}`);
  }
}

/**
 * Sorts schedules for the schedules table. The input is expected in the
 * default order (next date, ascending), which is kept as the tiebreaker
 * because Array.prototype.sort is stable. Whatever the sort, completed
 * schedules stay last and schedules without a value in the sorted column
 * follow the ones that have one.
 */
export function sortSchedules<T extends ScheduleEntity>(
  schedules: readonly T[],
  sort: ScheduleSort,
  names: ScheduleNameLookup,
): readonly T[] {
  if (sort.column === 'date' && sort.direction === 'asc') {
    return schedules;
  }
  const sign = sort.direction === 'asc' ? 1 : -1;
  return [...schedules].sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    const valueA = sortValue(a, sort.column, names);
    const valueB = sortValue(b, sort.column, names);
    if (!valueA || !valueB) {
      return (valueA ? 0 : 1) - (valueB ? 0 : 1);
    }
    // Next dates are ISO strings (YYYY-MM-DD), so they compare as text.
    const order =
      sort.column === 'date'
        ? valueA.localeCompare(valueB)
        : nameCollator.compare(valueA, valueB);
    return sign * order;
  });
}
