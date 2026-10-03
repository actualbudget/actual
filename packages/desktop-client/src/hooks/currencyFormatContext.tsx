import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

type CurrencyFormatOverride = { currencyCode: string; precision: number };

export const CurrencyFormatContext =
  createContext<CurrencyFormatOverride | null>(null);

/** Formats amounts inside in an account's recorded currency and precision. */
export function CurrencyFormatProvider({
  currencyCode,
  precision,
  children,
}: CurrencyFormatOverride & { children: ReactNode }) {
  return (
    <CurrencyFormatContext.Provider value={{ currencyCode, precision }}>
      {children}
    </CurrencyFormatContext.Provider>
  );
}

export function useCurrencyFormatOverride() {
  return useContext(CurrencyFormatContext);
}
