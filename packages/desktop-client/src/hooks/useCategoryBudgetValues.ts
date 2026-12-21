import { useEffect, useState } from 'react';

import * as monthUtils from '@actual-app/core/shared/months';
import type { CategoryEntity } from '@actual-app/core/types/models';

import type { CategoryBudgetValues } from '#components/budget/categoryFilter';
import { envelopeBudget, trackingBudget } from '#spreadsheet/bindings';

import { useSpreadsheet } from './useSpreadsheet';

type UseCategoryBudgetValuesProps = {
  type: 'envelope' | 'tracking';
  month: string;
  categoryIds: Array<CategoryEntity['id']>;
  /** Skip binding the cells, e.g. while no filter needs them. */
  enabled?: boolean;
};

type UseCategoryBudgetValuesResult = {
  values: ReadonlyMap<CategoryEntity['id'], CategoryBudgetValues>;
  /** False until every cell of every category has reported its value. */
  isLoaded: boolean;
};

const fields = ['budgeted', 'balance', 'goal', 'longGoal'] as const;
const emptyValues: ReadonlyMap<CategoryEntity['id'], CategoryBudgetValues> =
  new Map();

/**
 * Live budgeted, balance and goal values of the given categories for one
 * month, keyed by category id. A category is missing until its cells load.
 */
export function useCategoryBudgetValues({
  type,
  month,
  categoryIds,
  enabled = true,
}: UseCategoryBudgetValuesProps): UseCategoryBudgetValuesResult {
  const spreadsheet = useSpreadsheet();

  // A stable key, so a new array with the same ids does not rebind every cell
  const categoryIdsKey = categoryIds.join(',');
  // What the stored values were read for; values for another key are stale
  const valuesKey = `${type}|${month}|${categoryIdsKey}`;
  const [state, setState] = useState<{
    key: string;
    values: Map<CategoryEntity['id'], CategoryBudgetValues>;
    isLoaded: boolean;
  }>({ key: '', values: new Map(), isLoaded: false });

  useEffect(() => {
    if (!enabled || categoryIdsKey === '') {
      return;
    }

    const budget = type === 'tracking' ? trackingBudget : envelopeBudget;
    const sheetName = monthUtils.sheetForMonth(month);
    const bindingFor = {
      budgeted: budget.catBudgeted,
      balance: budget.catBalance,
      goal: budget.catGoal,
      longGoal: budget.catLongGoal,
    };
    const ids = categoryIdsKey.split(',');
    // A read can answer after its month is left; it must not overwrite the
    // values of the month now shown
    let isActive = true;
    // Every cell reports once its first read returns, even an empty one
    const reported = new Set<string>();
    const cellCount = ids.length * fields.length;

    const unbinds = ids.flatMap(categoryId =>
      fields.map(field =>
        spreadsheet.bind(sheetName, bindingFor[field](categoryId), result => {
          if (!isActive) {
            return;
          }
          const value = typeof result.value === 'number' ? result.value : null;
          reported.add(`${categoryId}:${field}`);
          const isLoaded = reported.size === cellCount;

          setState(prev => {
            const prevValues = prev.key === valuesKey ? prev.values : new Map();
            const current = prevValues.get(categoryId);
            const isSameValue = current != null && current[field] === value;
            if (isSameValue && prev.key === valuesKey) {
              return prev.isLoaded === isLoaded ? prev : { ...prev, isLoaded };
            }
            const next = new Map(prevValues);
            next.set(categoryId, {
              budgeted: null,
              balance: null,
              goal: null,
              longGoal: null,
              ...current,
              [field]: value,
            });
            return { key: valuesKey, values: next, isLoaded };
          });
        }),
      ),
    );

    return () => {
      isActive = false;
      unbinds.forEach(unbind => unbind());
      // Values stop updating once unbound, so they may be out of date by the
      // time this month is shown again: forget them, so it reads afresh
      setState(prev =>
        prev.key === valuesKey
          ? { key: '', values: new Map(), isLoaded: false }
          : prev,
      );
    };
  }, [categoryIdsKey, enabled, month, spreadsheet, type, valuesKey]);

  if (!enabled || state.key !== valuesKey) {
    return { values: emptyValues, isLoaded: !enabled || categoryIdsKey === '' };
  }
  return { values: state.values, isLoaded: state.isLoaded };
}
