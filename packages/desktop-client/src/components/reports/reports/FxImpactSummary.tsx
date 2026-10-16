import type { FxImpactResult } from '@actual-app/core/types/models';

import { MonthlyFxImpact } from '#components/reports/reports/MonthlyFxImpact';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';

export function FxImpactSummary({
  result,
  compact = false,
}: {
  result: FxImpactResult;
  compact?: boolean;
}) {
  return (
    <CurrencyFormatProvider
      currencyCode={result.budgetCurrency}
      precision={result.basePrecision}
    >
      <MonthlyFxImpact months={result.months} compact={compact} />
    </CurrencyFormatProvider>
  );
}
