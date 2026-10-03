import type { ReactNode } from 'react';

import { CurrencyFormatContext } from '#hooks/currencyFormatContext';

/** Restores budget-currency formatting for base amounts nested inside. */
export function BudgetCurrencyFormat({ children }: { children: ReactNode }) {
  return (
    <CurrencyFormatContext.Provider value={null}>
      {children}
    </CurrencyFormatContext.Provider>
  );
}
