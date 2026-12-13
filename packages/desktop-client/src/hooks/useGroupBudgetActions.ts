import { useTranslation } from 'react-i18next';

import type { CategoryGroupEntity } from '@actual-app/core/types/models';

import type { CategoryMonthProps } from '#components/budget';

export function useGroupBudgetActions(
  group: CategoryGroupEntity,
  month: string,
  onBudgetAction: CategoryMonthProps['onBudgetAction'],
) {
  const { t } = useTranslation();
  const groupName = group.name;

  return {
    actions: {
      onCopyLastMonthAverage: () => {
        onBudgetAction(
          month,
          'copy-group-last',
          { group: group.id },
          t(
            "{{groupName}} budgets have been set to last month's budgeted amounts.",
            { groupName },
          ),
        );
      },
      onSetMonthsAverage: (numberOfMonths: number) => {
        if (
          numberOfMonths !== 3 &&
          numberOfMonths !== 6 &&
          numberOfMonths !== 12
        ) {
          return;
        }
        onBudgetAction(
          month,
          `set-group-${numberOfMonths}-avg`,
          { group: group.id },
          t(
            '{{groupName}} budgets have been set to {{numberOfMonths}}-month average.',
            { groupName, numberOfMonths },
          ),
        );
      },
      onApplyBudgetTemplate: () => {
        onBudgetAction(
          month,
          'apply-multiple-templates',
          {
            categories: (group.categories ?? [])
              .filter(c => !c.hidden)
              .map(c => c.id),
          },
          t('{{groupName}} budget templates have been applied.', { groupName }),
        );
      },
    },
    onCopyUntilYearEnd: () => {
      onBudgetAction(
        month,
        'copy-group-until-year-end',
        { group: group.id },
        t('{{groupName}} budgets copied until year end.', { groupName }),
      );
    },
  };
}
