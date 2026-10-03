import { NativeAmountText } from '#components/modals/NativeAmountText';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';

export function NativeAmount({
  amount,
  currencyCode,
  precision,
}: {
  amount: number;
  currencyCode: string;
  precision: number;
}) {
  return (
    <CurrencyFormatProvider currencyCode={currencyCode} precision={precision}>
      <NativeAmountText amount={amount} />
    </CurrencyFormatProvider>
  );
}
