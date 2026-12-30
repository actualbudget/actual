import { useLayoutEffect, useMemo, useState } from 'react';

import * as monthUtils from '@actual-app/core/shared/months';
import type {
  CategoryEntity,
  CategoryGroupEntity,
} from '@actual-app/core/types/models';

import {
  addToBeBudgetedGroup,
  removeCategoriesFromGroups,
} from '#components/budget/util';
import { envelopeBudget } from '#spreadsheet/bindings';

import { useCategories } from './useCategories';
import { useSpreadsheet } from './useSpreadsheet';

type UseCoveringCategoryGroupsProps = {
  month: string;
  /** The category to cover, which cannot cover itself. */
  categoryId?: CategoryEntity['id'];
  showToBeBudgeted: boolean;
};

/**
 * The categories, and "To Budget", that have money to cover overspending or
 * overbudgeting with. Covering from any other does nothing, so they are left
 * out.
 */
export function useCoveringCategoryGroups({
  month,
  categoryId,
  showToBeBudgeted,
}: UseCoveringCategoryGroupsProps): {
  categoryGroups: CategoryGroupEntity[];
  isLoading: boolean;
} {
  const spreadsheet = useSpreadsheet();
  const sheetName = monthUtils.sheetForMonth(month);
  // The placeholder has no categories, which is not the same as none with money
  const { data, isPlaceholderData } = useCategories();

  const candidateGroups = useMemo(() => {
    const expenseGroups = (data?.grouped ?? [])
      .filter(group => !group.is_income && !group.hidden)
      .map(group => ({
        ...group,
        categories: group.categories?.filter(category => !category.hidden),
      }));
    return removeCategoriesFromGroups(
      showToBeBudgeted ? addToBeBudgetedGroup(expenseGroups) : expenseGroups,
      ...(categoryId ? [categoryId] : []),
    );
  }, [data, categoryId, showToBeBudgeted]);

  const [balances, setBalances] = useState<{
    sheetName: string;
    byCategory: ReadonlyMap<CategoryEntity['id'], number>;
  }>({ sheetName, byCategory: new Map() });

  // Known balances are reported right away, so a layout effect avoids a
  // flash of the menu without its list
  useLayoutEffect(() => {
    // A balance can still arrive after its month is no longer shown
    let isActive = true;
    const unbindList = candidateGroups
      .flatMap(group => group.categories ?? [])
      .map(({ id }) =>
        spreadsheet.bind(
          sheetName,
          id === 'to-budget'
            ? envelopeBudget.toBudget
            : envelopeBudget.catBalance(id),
          ({ value }) => {
            if (!isActive) {
              return;
            }
            const balance = typeof value === 'number' ? value : 0;
            setBalances(previous => {
              const byCategory =
                previous.sheetName === sheetName
                  ? previous.byCategory
                  : new Map<CategoryEntity['id'], number>();
              return byCategory.get(id) === balance
                ? previous
                : {
                    sheetName,
                    byCategory: new Map(byCategory).set(id, balance),
                  };
            });
          },
        ),
      );
    return () => {
      isActive = false;
      unbindList.forEach(unbind => unbind());
    };
  }, [candidateGroups, sheetName, spreadsheet]);

  const byCategory =
    balances.sheetName === sheetName ? balances.byCategory : null;
  const candidateIds = candidateGroups.flatMap(
    group => group.categories?.map(({ id }) => id) ?? [],
  );
  const isLoading =
    !data || isPlaceholderData || candidateIds.some(id => !byCategory?.has(id));
  // As text, so the groups only change when the categories in them do. A new
  // list would reset what is being typed to search it.
  const availableIds = isLoading
    ? ''
    : candidateIds.filter(id => (byCategory?.get(id) ?? 0) > 0).join();

  const categoryGroups = useMemo(() => {
    const ids = new Set(availableIds.split(','));
    return candidateGroups
      .map(group => ({
        ...group,
        categories: group.categories?.filter(({ id }) => ids.has(id)),
      }))
      .filter(group => group.categories?.length);
  }, [availableIds, candidateGroups]);

  return { categoryGroups, isLoading };
}
