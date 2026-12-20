import { InlineForeignSplitInner } from '#components/transactions/InlineForeignSplitInner';
import type { InlineForeignSplitProps } from '#components/transactions/InlineForeignSplitInner';
import { BudgetCurrencyFormat } from '#hooks/BudgetCurrencyFormat';

export function InlineForeignSplit(props: InlineForeignSplitProps) {
  return (
    <BudgetCurrencyFormat>
      <InlineForeignSplitInner {...props} />
    </BudgetCurrencyFormat>
  );
}
