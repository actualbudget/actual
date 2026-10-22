import type { CSSProperties } from 'react';

import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import * as monthUtils from '@actual-app/core/shared/months';

import type { useBudgetComponents } from '..';

export const amountFields = ['budgeted', 'spent', 'balance'] as const;

export function fieldStyle(name: (typeof amountFields)[number]): CSSProperties {
  return {
    textAlign: 'right',
    ...(name === 'balance' && { paddingRight: styles.monthRightPadding }),
  };
}

export function monthStyle(month: string): CSSProperties {
  return {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: monthUtils.isCurrentMonth(month)
      ? theme.budgetCurrentMonth
      : theme.budgetOtherMonth,
  };
}

export type MonthComponent = ReturnType<
  typeof useBudgetComponents
>['ExpenseCategoryComponent'];

export type GroupMonthComponent = ReturnType<
  typeof useBudgetComponents
>['ExpenseGroupComponent'];
