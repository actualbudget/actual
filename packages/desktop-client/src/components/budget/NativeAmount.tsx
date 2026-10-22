import type { CSSProperties } from 'react';

import { Amount } from '#components/budget/pocketDisplay';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';

/** A native amount, an integer at the slot's display precision. */
export function NativeAmount({
  value,
  currency,
  precision,
  style,
}: {
  value: number | null;
  currency: string;
  precision: number;
  style?: CSSProperties;
}) {
  return (
    <CurrencyFormatProvider currencyCode={currency} precision={precision}>
      <Amount value={value} style={style} />
    </CurrencyFormatProvider>
  );
}
