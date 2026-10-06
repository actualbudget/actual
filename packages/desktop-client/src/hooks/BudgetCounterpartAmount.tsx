import { BudgetCurrencyFormat } from '#hooks/BudgetCurrencyFormat';
import { CounterpartAmount } from '#hooks/CounterpartAmount';

export function BudgetCounterpartAmount({ amount }: { amount: number }) {
  return (
    <BudgetCurrencyFormat>
      <CounterpartAmount amount={amount} />
    </BudgetCurrencyFormat>
  );
}
