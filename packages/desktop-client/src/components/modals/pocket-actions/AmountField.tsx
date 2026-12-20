import { PocketAmountInput } from '#components/modals/pocket-actions/PocketAmountInput';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';

/**
 * An amount input parsed at a currency's precision (the budget currency
 * when none is given). Reports null while the text is not an amount.
 */
export function AmountField({
  currency,
  precision,
  ...props
}: {
  label: string;
  currency?: string;
  precision?: number;
  initial?: number | null;
  onChange: (value: number | null, precision: number) => void;
}) {
  if (!currency || precision === undefined) {
    return <PocketAmountInput {...props} />;
  }
  return (
    <CurrencyFormatProvider currencyCode={currency} precision={precision}>
      <PocketAmountInput {...props} />
    </CurrencyFormatProvider>
  );
}
