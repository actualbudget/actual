import { useTranslation } from 'react-i18next';

import { SpaceBetween } from '@actual-app/components/space-between';
import { amountToInteger, integerToAmount } from '@actual-app/core/shared/util';
import type { GoalTemplate } from '@actual-app/core/types/models/templates';

import { updateTemplate } from '#components/budget/goals/actions';
import type { Action } from '#components/budget/goals/actions';
import { FormField, FormLabel } from '#components/forms';
import { AmountInputWithMobileCalculator } from '#components/util/AmountInputWithMobileCalculator';

type LongTermGoalAutomationProps = {
  template: GoalTemplate;
  dispatch: (action: Action) => void;
};

export function LongTermGoalAutomation({
  template,
  dispatch,
}: LongTermGoalAutomationProps) {
  const { t } = useTranslation();
  const amount = amountToInteger(template.amount);

  return (
    <SpaceBetween align="center" gap={10} style={{ marginTop: 10 }}>
      <FormField style={{ flex: 1 }}>
        <FormLabel title={t('Target amount')} htmlFor="goal-amount-field" />
        <AmountInputWithMobileCalculator
          id="goal-amount-field"
          value={amount}
          sign="+"
          onUpdate={(value: number) =>
            dispatch(
              updateTemplate({
                type: 'goal',
                amount: integerToAmount(value),
              }),
            )
          }
        />
      </FormField>
    </SpaceBetween>
  );
}
