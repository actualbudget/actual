import { EstimateLines } from '#components/accounts/EstimateLines';
import { BudgetCurrencyFormat } from '#hooks/BudgetCurrencyFormat';
import type { CurrentEstimateLinesProps } from '#hooks/useCurrentEstimateLines';

/**
 * A foreign account's current-rate estimate and recorded base, or a group's
 * converted total, beneath the stored balance it never replaces.
 */
export function CurrentEstimateLines(props: CurrentEstimateLinesProps) {
  return (
    <BudgetCurrencyFormat>
      <EstimateLines {...props} />
    </BudgetCurrencyFormat>
  );
}
