import { Trans } from 'react-i18next';

import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';

/** A native amount in its account's recorded currency and precision. */
export function NativeAmount({
  value,
  currency,
  precision,
}: {
  value: number | null;
  currency: string;
  precision: number | null;
}) {
  if (precision === null) {
    return (
      <span>
        <Trans>Unavailable: recorded precision unavailable</Trans>
      </span>
    );
  }
  return (
    <CurrencyFormatProvider currencyCode={currency} precision={precision}>
      <FxAmount value={value} />
    </CurrencyFormatProvider>
  );
}
