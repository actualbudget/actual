import { useState } from 'react';

import type {
  CategoryEntity,
  CategoryGroupEntity,
} from '@actual-app/core/types/models';

import {
  keepShownCategories,
  matchesCategoryFilter,
  resolveCategoryFilter,
} from '#components/budget/categoryFilter';
import type { BudgetCategoryFilter } from '#components/budget/categoryFilter';

import { useCategoryBudgetValues } from './useCategoryBudgetValues';
import { useFeatureFlag } from './useFeatureFlag';
import { useFormat } from './useFormat';
import { useLocalPref } from './useLocalPref';

type UseBudgetCategoryFilterProps = {
  type: 'envelope' | 'tracking';
  /** The month whose values decide what matches. */
  month: string;
  categoryGroups: CategoryGroupEntity[];
  showHiddenCategories: boolean;
};

export type UseBudgetCategoryFilterResult = {
  filter: BudgetCategoryFilter;
  /** The filters to offer, in menu order. */
  filters: BudgetCategoryFilter[];
  setFilter: (filter: BudgetCategoryFilter) => void;
  /** The categories to show; null shows every category. */
  filteredCategoryIds: ReadonlySet<CategoryEntity['id']> | null;
  /** Groups added under this filter, shown even without a matching category. */
  addedGroupIds: ReadonlySet<CategoryGroupEntity['id']>;
  /** How many categories match right now, not counting kept rows. */
  count: number;
  /** The filter's values are still loading, so nothing is known to match. */
  isLoading: boolean;
  /** How many categories each filter matches; null until known. */
  counts: Partial<Record<BudgetCategoryFilter, number>> | null;
  /** Tell the hook the menu is open, so it can load the counts. */
  setIsMenuOpen: (isOpen: boolean) => void;
};

/**
 * The budget's category filter, shared by the desktop and mobile budget
 * pages. The choice is kept per budget file in local storage, so it survives
 * reloads and leaving the budget page.
 */
export function useBudgetCategoryFilter({
  type,
  month,
  categoryGroups,
  showHiddenCategories,
}: UseBudgetCategoryFilterProps): UseBudgetCategoryFilterResult {
  const [savedFilter, setFilter] = useLocalPref('budget.categoryFilter');
  const isGoalTemplatesEnabled = useFeatureFlag('goalTemplatesEnabled');
  const { filters, active: filter } = resolveCategoryFilter(
    savedFilter,
    isGoalTemplatesEnabled,
  );
  const format = useFormat();

  // The categories the budget would show without a filter
  const shownCategories = categoryGroups
    .filter(group => showHiddenCategories || !group.hidden)
    .flatMap(group => group.categories ?? [])
    .filter(category => showHiddenCategories || !category.hidden);

  const isFiltering = filter !== 'all';
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // Values are only read while they are needed, so an unfiltered budget
  // does no extra work
  const isReading = isFiltering || isMenuOpen;
  const { values, isLoaded } = useCategoryBudgetValues({
    type,
    month,
    categoryIds: shownCategories.map(category => category.id),
    enabled: isReading,
  });
  // Until every value is in, matching would be guessed from partial data
  const isLoading = isReading && !isLoaded;

  function getMatchingCategories(option: BudgetCategoryFilter) {
    return shownCategories.filter(category =>
      matchesCategoryFilter(
        option,
        values.get(category.id),
        format.currency.decimalPlaces,
        category.is_income,
      ),
    );
  }

  const matchingCategoryIds =
    isFiltering && !isLoading
      ? new Set(getMatchingCategories(filter).map(category => category.id))
      : null;

  const counts =
    isReading && !isLoading
      ? Object.fromEntries(
          filters.map(option => [option, getMatchingCategories(option).length]),
        )
      : null;

  // Rows stay until the filter or month changes, or the page is left, so a
  // category edited out of the filter does not vanish mid-edit
  const shownKey = `${filter}|${month}`;
  const [shown, setShown] = useState<{
    key: string;
    ids: ReadonlySet<CategoryEntity['id']>;
    /** Every category and group there was when the filter was applied. */
    initialIds: ReadonlySet<string>;
  } | null>(null);
  const previousShown = shown?.key === shownKey ? shown : null;
  const previousShownIds = previousShown?.ids ?? null;
  const isAdded = ({ id }: { id: string }) =>
    previousShown != null && !previousShown.initialIds.has(id);
  // A category just added matches nothing yet, but hiding it would look as if
  // it was not saved
  const addedCategoryIds = shownCategories
    .filter(isAdded)
    .map(category => category.id);
  const addedGroupIds = new Set(
    categoryGroups.filter(isAdded).map(group => group.id),
  );
  const nextShownIds =
    matchingCategoryIds || previousShownIds
      ? keepShownCategories(
          previousShownIds,
          new Set([...(matchingCategoryIds ?? []), ...addedCategoryIds]),
        )
      : null;
  // Adjusting state while rendering, as React recommends over an effect
  if (shown && (!isFiltering || shown.key !== shownKey)) {
    // Forget the kept rows once the filter or month changes, even while the
    // new month loads, so coming back to a month starts afresh
    setShown(null);
  } else if (
    nextShownIds &&
    nextShownIds !== previousShownIds &&
    // Before the categories load, all of them would later count as added
    categoryGroups.length > 0
  ) {
    setShown({
      key: shownKey,
      ids: nextShownIds,
      initialIds:
        previousShown?.initialIds ??
        new Set(
          categoryGroups.flatMap(group => [
            group.id,
            ...(group.categories ?? []).map(category => category.id),
          ]),
        ),
    });
  }

  const filteredCategoryIds = isFiltering
    ? (nextShownIds ?? new Set<CategoryEntity['id']>())
    : null;

  return {
    filter,
    filters,
    setFilter,
    filteredCategoryIds,
    addedGroupIds,
    count:
      matchingCategoryIds?.size ??
      filteredCategoryIds?.size ??
      shownCategories.length,
    isLoading: isFiltering && isLoading,
    counts,
    setIsMenuOpen,
  };
}
