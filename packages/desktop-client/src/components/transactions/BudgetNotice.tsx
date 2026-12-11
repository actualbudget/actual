import { BudgetNoticeInner } from '#components/transactions/BudgetNoticeInner';
import { BudgetCurrencyFormat } from '#hooks/BudgetCurrencyFormat';
import type { EditEffectsState } from '#hooks/useEditEffects';

/**
 * Names each budgeted month a dialog save changes, with each category's
 * base change. Informational: Save stays the confirmation.
 */
export function BudgetNotice({ effects }: { effects: EditEffectsState }) {
  return (
    <BudgetCurrencyFormat>
      <BudgetNoticeInner effects={effects} />
    </BudgetCurrencyFormat>
  );
}
