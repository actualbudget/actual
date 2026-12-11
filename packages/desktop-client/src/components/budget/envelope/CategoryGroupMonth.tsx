import type { ComponentProps } from 'react';

import { usePocketGroupTotals } from '#components/budget/pocketDisplay';

import type { GroupMonthComponent } from './pocketRowShared';

/**
 * A group's month: with pocket categories, the sum of what its categories
 * display (read only) in place of its cells. Its budget menu still sets only
 * budget-currency amounts.
 */
export function CategoryGroupMonth({
  MonthComponent,
  ...props
}: ComponentProps<GroupMonthComponent> & {
  MonthComponent: GroupMonthComponent;
}) {
  const totals = usePocketGroupTotals(props.group, props.month);
  return <MonthComponent {...props} totals={totals} />;
}
