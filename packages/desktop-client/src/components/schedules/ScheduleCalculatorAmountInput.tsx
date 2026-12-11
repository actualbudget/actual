import { useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';
import { amountToInteger, integerToAmount } from '@actual-app/core/shared/util';

import { CalculatorAmountInput } from '#components/mobile/transactions/CalculatorAmountInput';
import { scrollAboveKeypad } from '#components/util/AmountInputWithMobileCalculator';
import type { AmountRange } from '#components/util/betweenRange';
import { useAmountPrecision } from '#hooks/useAmountPrecision';

type ScheduleCalculatorAmountInputProps = {
  id?: string;
  /** A single amount, or a range for the "is between" operator */
  amount: null | number | AmountRange;
  onChange: (amount: number | AmountRange) => void;
};

export function ScheduleCalculatorAmountInput({
  id,
  amount,
  onChange,
}: ScheduleCalculatorAmountInputProps) {
  const { t } = useTranslation();

  if (typeof amount === 'object' && amount !== null) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <CentsAmountInput
          id={id}
          cents={amount.num1}
          onChange={num1 => onChange({ ...amount, num1 })}
        />
        <View style={{ margin: '0 5px' }}>{t('and')}</View>
        <CentsAmountInput
          cents={amount.num2}
          onChange={num2 => onChange({ ...amount, num2 })}
        />
      </View>
    );
  }

  return (
    <CentsAmountInput
      id={id}
      cents={typeof amount === 'number' ? amount : 0}
      onChange={onChange}
    />
  );
}

type CentsAmountInputProps = {
  id?: string;
  cents: number;
  onChange: (cents: number) => void;
};

const inputStyle = { flex: 1, minWidth: 0 };

// Scheduled amounts are stored as integers; the calculator works in currency
function CentsAmountInput({ id, cents, onChange }: CentsAmountInputProps) {
  const precision = useAmountPrecision();
  return (
    <CalculatorAmountInput
      id={id}
      negate
      variant="signed"
      value={integerToAmount(cents, precision)}
      onChange={amount => onChange(amountToInteger(amount, precision))}
      onFocus={scrollAboveKeypad}
      style={inputStyle}
    />
  );
}
