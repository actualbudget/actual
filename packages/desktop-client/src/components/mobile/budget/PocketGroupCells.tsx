import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';
import type { CategoryGroupEntity } from '@actual-app/core/types/models';

import type { CategoryMonthProps } from '#components/budget';
import { GroupAmount } from '#components/budget/GroupAmount';
import type { GroupTotals } from '#components/budget/pocketDisplay';
import { AmountColumns } from '#components/mobile/budget/AmountColumns';
import type { Columns } from '#components/mobile/budget/AmountColumns';
import { GroupBudgetButton } from '#components/mobile/budget/GroupBudgetButton';

/**
 * A group with pocket categories: the sum of what they display, read only.
 * Its budget menu still sets only budget-currency amounts.
 */
export function PocketGroupCells({
  group,
  month,
  totals,
  onBudgetAction,
  ...columns
}: Columns & {
  group: CategoryGroupEntity;
  month: string;
  totals: GroupTotals;
  onBudgetAction?: CategoryMonthProps['onBudgetAction'];
}) {
  const { t } = useTranslation();
  const budgeted = (
    <GroupAmount total={totals.budgeted} style={groupAmountStyle} />
  );
  return (
    <View
      role="group"
      aria-label={t('{{group}} totals', { group: group.name })}
      style={{ paddingRight: 5 }}
    >
      <AmountColumns
        {...columns}
        amounts={[
          onBudgetAction && !group.hidden ? (
            <GroupBudgetButton
              group={group}
              month={month}
              onBudgetAction={onBudgetAction}
            >
              {budgeted}
            </GroupBudgetButton>
          ) : (
            budgeted
          ),
          <GroupAmount total={totals.spent} style={groupAmountStyle} />,
          <GroupAmount total={totals.balance} style={groupAmountStyle} />,
        ]}
      />
    </View>
  );
}

const groupAmountStyle: CSSProperties = { fontSize: 12, fontWeight: 500 };
