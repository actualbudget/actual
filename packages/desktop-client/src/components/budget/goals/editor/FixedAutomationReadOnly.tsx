import { Trans } from 'react-i18next';

import { amountToInteger } from '@actual-app/core/shared/util';
import type { PeriodicTemplate } from '@actual-app/core/types/models/templates';

import { FinancialText } from '#components/FinancialText';
import { useFormat } from '#hooks/useFormat';

type FixedAutomationReadOnlyProps = {
  template: PeriodicTemplate;
};

export function FixedAutomationReadOnly({
  template,
}: FixedAutomationReadOnlyProps) {
  const format = useFormat();
  const amount = format(amountToInteger(template.amount), 'financial');
  const periodAmount = template.period?.amount ?? 1;
  const periodUnit = template.period?.period ?? 'month';

  switch (periodUnit) {
    case 'day':
      return (
        <Trans values={{ amount, count: periodAmount }} count={periodAmount}>
          Budget <FinancialText>{'{{amount}}'}</FinancialText> every{' '}
          {{ count: periodAmount }} days
        </Trans>
      );
    case 'week':
      return (
        <Trans values={{ amount, count: periodAmount }} count={periodAmount}>
          Budget <FinancialText>{'{{amount}}'}</FinancialText> every{' '}
          {{ count: periodAmount }} weeks
        </Trans>
      );
    case 'month':
      return (
        <Trans values={{ amount, count: periodAmount }} count={periodAmount}>
          Budget <FinancialText>{'{{amount}}'}</FinancialText> every{' '}
          {{ count: periodAmount }} months
        </Trans>
      );
    case 'year':
      return (
        <Trans values={{ amount, count: periodAmount }} count={periodAmount}>
          Budget <FinancialText>{'{{amount}}'}</FinancialText> every{' '}
          {{ count: periodAmount }} years
        </Trans>
      );
    default:
      return null;
  }
}
