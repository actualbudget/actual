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
    const unbindList = candidateGroups
      .flatMap(group => group.categories ?? [])
      .map(({ id }) =>
        spreadsheet.bind(
          sheetName,
          id === 'to-budget'
            ? envelopeBudget.toBudget
            : envelopeBudget.catBalance(id),
          ({ value }) => {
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
    return () => unbindList.forEach(unbind => unbind());
  }, [candidateGroups, sheetName, spreadsheet]);

  return useMemo(() => {
    const byCategory =
      balances.sheetName === sheetName ? balances.byCategory : null;
    const isLoading =
      !data ||
      isPlaceholderData ||
      candidateGroups.some(group =>
        group.categories?.some(({ id }) => !byCategory?.has(id)),
      );
    return {
      isLoading,
      categoryGroups: isLoading
        ? []
        : candidateGroups
            .map(group => ({
              ...group,
              categories: group.categories?.filter(
                ({ id }) => (byCategory?.get(id) ?? 0) > 0,
              ),
            }))
            .filter(group => group.categories?.length),
    };
  }, [balances, candidateGroups, data, isPlaceholderData, sheetName]);
}
