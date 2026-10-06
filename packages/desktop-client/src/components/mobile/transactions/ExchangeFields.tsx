import { ExchangeFieldsInner } from '#components/mobile/transactions/ExchangeFieldsInner';
import type { ExchangeFieldsProps } from '#components/mobile/transactions/ExchangeFieldsInner';
import { BudgetCurrencyFormat } from '#hooks/BudgetCurrencyFormat';

/**
 * The other side of an exchange transfer in the mobile transaction form,
 * outside any foreign account's format so budget amounts keep their scale.
 */
export function ExchangeFields(props: ExchangeFieldsProps) {
  return (
    <BudgetCurrencyFormat>
      <ExchangeFieldsInner {...props} />
    </BudgetCurrencyFormat>
  );
}
