import { useState } from 'react';
import type { ComponentProps, FocusEvent } from 'react';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { theme } from '@actual-app/components/theme';
import { amountToInteger, integerToAmount } from '@actual-app/core/shared/util';

import { CalculatorAmountInput } from '#components/mobile/transactions/CalculatorAmountInput';
import { useAmountPrecision } from '#hooks/useAmountPrecision';
import { useFeatureFlag } from '#hooks/useFeatureFlag';

import { AmountInput } from './AmountInput';

type AmountInputWithMobileCalculatorProps = Pick<
  ComponentProps<typeof AmountInput>,
  'id' | 'ref' | 'value' | 'sign' | 'zeroSign' | 'style' | 'inputStyle'
> & {
  onUpdate: (amount: number) => void;
};

// The keypad covers the lower half of the screen
export function scrollAboveKeypad(event: FocusEvent<HTMLInputElement>) {
  event.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * The regular amount input, swapped for the calculator on mobile when the
 * experimental mobile calculator is enabled.
 */
export function AmountInputWithMobileCalculator({
  onUpdate,
  ...props
}: AmountInputWithMobileCalculatorProps) {
  const { isNarrowWidth } = useResponsive();
  const mobileCalculatorEnabled = useFeatureFlag('mobileCalculator');
  const [resetKey, setResetKey] = useState(0);
  const precision = useAmountPrecision();

  if (!isNarrowWidth || !mobileCalculatorEnabled) {
    return <AmountInput {...props} onUpdate={onUpdate} />;
  }

  const { id, value, sign, zeroSign = '-', style } = props;

  if (sign) {
    // The sign is fixed, so there is no sign button and a negative result
    // (the keypad's +/- or "5-10") is saved as its absolute amount
    return (
      <CalculatorAmountInput
        key={resetKey}
        id={id}
        value={integerToAmount(Math.abs(value || 0), precision)}
        onChange={amount => {
          const cents = amountToInteger(amount, precision);
          if (cents < 0) {
            // The saved amount may equal the old one, which would leave the
            // negative text in place
            setResetKey(key => key + 1);
          }
          onUpdate(Math.abs(cents));
        }}
        onFocus={scrollAboveKeypad}
        style={{ flex: 1, minWidth: 0, color: theme.formInputText, ...style }}
      />
    );
  }

  return (
    <CalculatorAmountInput
      id={id}
      negate={zeroSign === '-'}
      variant="signed"
      value={integerToAmount(value || 0, precision)}
      onChange={amount => onUpdate(amountToInteger(amount, precision))}
      onFocus={scrollAboveKeypad}
      style={{ flex: 1, minWidth: 0, ...style }}
    />
  );
}
