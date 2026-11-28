import { useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';
import { amountToInteger, integerToAmount } from '@actual-app/core/shared/util';

import { CalculatorAmountInput } from '#components/mobile/transactions/CalculatorAmountInput';
import type { AmountRange } from '#components/util/betweenRange';

type ScheduleCalculatorAmountInputProps = {
  id?: string;
  /** A single amount, or a range for the "is between" operator */
  amount: null | number | AmountRange;
  onChange: (amount: number | AmountRange) => void;
};

const inputStyle = { flex: 1, minWidth: 0 };

// Scheduled amounts are stored in cents; the calculator works in currency
export function ScheduleCalculatorAmountInput({
  id,
  amount,
  onChange,
}: ScheduleCalculatorAmountInputProps) {
  const { t } = useTranslation();

  if (typeof amount === 'object' && amount !== null) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <CalculatorAmountInput
          negate
          variant="signed"
          value={integerToAmount(amount.num1)}
          onChange={num1 =>
            onChange({ ...amount, num1: amountToInteger(num1) })
          }
          style={inputStyle}
        />
        <View style={{ margin: '0 5px' }}>{t('and')}</View>
        <CalculatorAmountInput
          negate
          variant="signed"
          value={integerToAmount(amount.num2)}
          onChange={num2 =>
            onChange({ ...amount, num2: amountToInteger(num2) })
          }
          style={inputStyle}
        />
      </View>
    );
  }

  return (
    <CalculatorAmountInput
      id={id}
      negate
      variant="signed"
      value={integerToAmount(typeof amount === 'number' ? amount : 0)}
      onChange={newAmount => onChange(amountToInteger(newAmount))}
      style={inputStyle}
    />
  );
}
