import type { ReactNode } from 'react';

import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';

/** Wraps an account's own displays in its currency when it is foreign. */
export function AccountCurrencyFormat({
  account,
  children,
}: {
  account?: { currency: string | null; currency_precision: number | null };
  children: ReactNode;
}) {
  if (!account?.currency || account.currency_precision == null) {
    return children;
  }
  return (
    <CurrencyFormatProvider
      currencyCode={account.currency}
      precision={account.currency_precision}
    >
      {children}
    </CurrencyFormatProvider>
  );
}
