import type {
  CategoryEntity,
  CategoryGroupEntity,
} from '@actual-app/core/types/models';
import type { LocalPrefs } from '@actual-app/core/types/prefs';

import { getGoalDifference } from './util';

export type BudgetCategoryFilter = NonNullable<
  LocalPrefs['budget.categoryFilter']
>;

export const budgetCategoryFilters = [
  'all',
  'underbudgeted',
  'overbudgeted',
  'available',
  'overspent',
] as const satisfies readonly BudgetCategoryFilter[];

const goalFilters: readonly BudgetCategoryFilter[] = [
  'underbudgeted',
  'overbudgeted',
];

/**
 * The filters to offer and the one in effect. Goal-based filters are only
 * offered while goal templates are on, like the rest of the goal UI; a
 * saved filter that is not offered falls back to all, without being erased.
 */
export function resolveCategoryFilter(
  saved: string | undefined,
  isGoalTemplatesEnabled: boolean,
): { filters: BudgetCategoryFilter[]; active: BudgetCategoryFilter } {
  const filters = budgetCategoryFilters.filter(
    filter => isGoalTemplatesEnabled || !goalFilters.includes(filter),
  );
  const active = filters.find(filter => filter === saved) ?? 'all';
  return { filters, active };
}

/**
 * The categories to keep on screen: everything shown so far under the same
 * filter, plus what matches now. A category that stops matching (say, it was
 * just funded up to its goal) stays until the filter changes, so rows do not
 * vanish while they are being edited. Returns `shown` itself when nothing is
 * added, so callers can tell nothing changed.
 */
export function keepShownCategories<Id>(
  shown: ReadonlySet<Id> | null,
  matching: ReadonlySet<Id>,
): ReadonlySet<Id> {
  if (!shown) {
    return matching;
  }
  for (const id of matching) {
    if (!shown.has(id)) {
      return new Set([...shown, ...matching]);
    }
  }
  return shown;
}

/**
 * Whether a group is on screen. While filtering, a group is left out unless
 * it lists a matching category or was added under the filter. A match can be
 * one the user has since hidden, which is not listed.
 */
export function isGroupShown(
  group: CategoryGroupEntity,
  {
    filteredCategoryIds,
    addedGroupIds,
    showHiddenCategories,
  }: {
    filteredCategoryIds: ReadonlySet<CategoryEntity['id']> | null;
    addedGroupIds: ReadonlySet<CategoryGroupEntity['id']>;
    showHiddenCategories: boolean;
  },
): boolean {
  if (group.hidden && !showHiddenCategories) {
    return false;
  }
  return (
    !filteredCategoryIds ||
    addedGroupIds.has(group.id) ||
    (group.categories ?? []).some(
      category =>
        filteredCategoryIds.has(category.id) &&
        (!category.hidden || showHiddenCategories),
    )
  );
}

/** The spreadsheet values of one category for one month. */
export type CategoryBudgetValues = {
  budgeted: number | null;
  balance: number | null;
  goal: number | null;
  longGoal: number | null;
};

/**
 * Whether a category belongs under the given filter.
 *
 * - underbudgeted: it has a goal and is funded below it
 * - overbudgeted: it has a goal and is funded above it
 * - available: its balance is positive
 * - overspent: its balance is negative
 *
 * Income categories never match available or overspent: their rows show the
 * amount received, not a balance to spend. (A tracking budget's income
 * balance is budgeted minus received, so it would call income that came in
 * above budget overspent.)
 *
 * Funding is compared as the goal indicator does: against the balance for a
 * long-term goal, against the budgeted amount otherwise. Every amount is
 * rounded as displayed first.
 */
export function matchesCategoryFilter(
  filter: BudgetCategoryFilter,
  values: CategoryBudgetValues | undefined,
  decimalPlaces = 2,
  isIncome = false,
): boolean {
  if (filter === 'all') {
    return true;
  }
  if (!values) {
    return false;
  }

  const balance = values.balance ?? 0;

  if (isIncome && (filter === 'available' || filter === 'overspent')) {
    return false;
  }
  if (filter === 'available') {
    return getGoalDifference(balance, 0, decimalPlaces) > 0;
  }
  if (filter === 'overspent') {
    return getGoalDifference(balance, 0, decimalPlaces) < 0;
  }

  if (values.goal == null) {
    return false;
  }

  const have = values.longGoal === 1 ? balance : (values.budgeted ?? 0);
  const diff = getGoalDifference(have, values.goal, decimalPlaces);

  return filter === 'underbudgeted' ? diff < 0 : diff > 0;
}
