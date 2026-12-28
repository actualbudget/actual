import type { BudgetShortcuts } from '@actual-app/core/types/prefs';

import { useFeatureFlag } from './useFeatureFlag';
import { useLocalPref } from './useLocalPref';

export const defaultBudgetShortcuts: BudgetShortcuts = {
  Enter: 'category',
  Tab: 'category',
  arrowKeys: false,
};

export const spreadsheetShortcuts: BudgetShortcuts = {
  Enter: 'category',
  Tab: 'month',
  arrowKeys: true,
};

export function useBudgetShortcuts() {
  const enabled = useFeatureFlag('customizeKeyboardShortcuts');
  const [shortcuts] = useLocalPref('budget.shortcuts');
  return {
    enabled,
    shortcuts: enabled && shortcuts ? shortcuts : defaultBudgetShortcuts,
  };
}
