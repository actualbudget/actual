import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Input } from '@actual-app/components/input';
import { Select } from '@actual-app/components/select';
import { SpaceBetween } from '@actual-app/components/space-between';
import { currentMonth, firstDayOfMonth } from '@actual-app/core/shared/months';
import { amountToInteger, integerToAmount } from '@actual-app/core/shared/util';
import type { PeriodicTemplate } from '@actual-app/core/types/models/templates';

import { updateTemplate } from '#components/budget/goals/actions';
import type { Action } from '#components/budget/goals/actions';
import { TWO_UP_FIELD_FLEX } from '#components/budget/goals/editor/fieldLayout';
import { FormField, FormLabel } from '#components/forms';
import { AmountInputWithMobileCalculator } from '#components/util/AmountInputWithMobileCalculator';
import { GenericInput } from '#components/util/GenericInput';
import { useFormat } from '#hooks/useFormat';

type FixedAutomationProps = {
  template: PeriodicTemplate;
  dispatch: (action: Action) => void;
};

type PeriodUnit = 'day' | 'week' | 'month' | 'year';

export const FixedAutomation = ({
  template,
  dispatch,
}: FixedAutomationProps) => {
  const { t } = useTranslation();
  const periodUnitOptions: Array<[PeriodUnit, string]> = [
    ['day', t('days')],
    ['week', t('weeks')],
    ['month', t('months')],
    ['year', t('years')],
  ];
  const format = useFormat();

  const amount = amountToInteger(template.amount, format.precision);
  const periodUnit = template.period?.period ?? 'month';
  const periodAmount = template.period?.amount ?? 1;
  const [rawPeriodAmount, setRawPeriodAmount] = useState(String(periodAmount));
  // Resync when a different automation row is selected (the component
  // instance is reused across rows).
  const [prevPeriodAmount, setPrevPeriodAmount] = useState(periodAmount);
  if (periodAmount !== prevPeriodAmount) {
    setPrevPeriodAmount(periodAmount);
    setRawPeriodAmount(String(periodAmount));
  }

  const updatePeriod = (period: PeriodicTemplate['period']) => {
    const isMonthly = period.period === 'month' && period.amount === 1;
    dispatch(
      updateTemplate({
        type: 'periodic',
        period,
        ...(!template.starting &&
          !isMonthly && { starting: firstDayOfMonth(currentMonth()) }),
      }),
    );
  };

  const onPeriodAmountChange = (value: string) => {
    setRawPeriodAmount(value);
    const parsed = Math.trunc(Number(value));
    if (value.trim() !== '' && parsed >= 1 && parsed !== periodAmount) {
      updatePeriod({ period: periodUnit, amount: parsed });
    }
  };

  const commitPeriodAmount = () => {
    const parsed = Math.max(1, Math.trunc(Number(rawPeriodAmount)) || 1);
    setRawPeriodAmount(String(parsed));
    if (parsed !== periodAmount) {
      updatePeriod({ period: periodUnit, amount: parsed });
    }
  };

  return (
    <SpaceBetween align="center" gap={10} style={{ marginTop: 10 }}>
      <FormField style={{ flex: TWO_UP_FIELD_FLEX }}>
        <FormLabel title={t('Amount')} htmlFor="amount-field" />
        <AmountInputWithMobileCalculator
          id="amount-field"
          value={amount}
          zeroSign="+"
          onUpdate={(value: number) =>
            dispatch(
              updateTemplate({
                type: 'periodic',
                amount: integerToAmount(value, format.precision),
              }),
            )
          }
        />
      </FormField>
      <FormField style={{ flex: TWO_UP_FIELD_FLEX }}>
        <FormLabel title={t('Every')} htmlFor="period-amount-field" />
        <Input
          id="period-amount-field"
          type="number"
          min={1}
          step={1}
          value={rawPeriodAmount}
          onChangeValue={onPeriodAmountChange}
          onBlur={commitPeriodAmount}
        />
      </FormField>
      <FormField style={{ flex: TWO_UP_FIELD_FLEX }}>
        <FormLabel title={t('Period')} htmlFor="period-unit-field" />
        <Select
          id="period-unit-field"
          value={periodUnit}
          onChange={value =>
            updatePeriod({ period: value, amount: periodAmount })
          }
          options={periodUnitOptions}
        />
      </FormField>
      <FormField style={{ flex: TWO_UP_FIELD_FLEX }}>
        <FormLabel title={t('Starting')} htmlFor="starting-field" />
        <GenericInput
          type="date"
          field="date"
          value={template.starting ?? ''}
          onChange={(value: string) =>
            dispatch(updateTemplate({ type: 'periodic', starting: value }))
          }
        />
      </FormField>
    </SpaceBetween>
  );
};
