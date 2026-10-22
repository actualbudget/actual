import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import type { CategoryEntity } from '@actual-app/core/types/models';

import { SlotSidebar } from '#components/budget/envelope/SlotSidebar';
import { RenderMonths } from '#components/budget/RenderMonths';
import { Row } from '#components/table';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { useBudgetComponents } from '..';

type BaseSlotRowProps = {
  category: CategoryEntity;
  editingCell: { id: string; cell: string } | null;
  onEditMonth: (id: CategoryEntity['id'], month: string) => void;
  onBudgetAction: (month: string, action: string, arg: unknown) => void;
  onShowActivity: (id: CategoryEntity['id'], month: string) => void;
};

/**
 * The base slot of a category with pockets: the category's own lane in the
 * budget currency, edited exactly as an ordinary category.
 */
export function BaseSlotRow({
  category,
  editingCell,
  onEditMonth,
  onBudgetAction,
  onShowActivity,
}: BaseSlotRowProps) {
  const [budgetCurrency = ''] = useSyncedPref('defaultCurrencyCode');
  const { ExpenseCategoryComponent: MonthComponent } = useBudgetComponents();
  return (
    <Row collapsed style={{ backgroundColor: theme.budgetCurrentMonth }}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <SlotSidebar label={budgetCurrency} />
        <RenderMonths>
          {({ month }) => (
            <MonthComponent
              month={month}
              category={category}
              editing={
                editingCell?.id === category.id && editingCell.cell === month
              }
              // An empty id ends editing, as an ordinary category's null does.
              onEdit={(id, m) => onEditMonth(id ?? '', m ?? month)}
              onBudgetAction={onBudgetAction}
              onShowActivity={onShowActivity}
            />
          )}
        </RenderMonths>
      </View>
    </Row>
  );
}
