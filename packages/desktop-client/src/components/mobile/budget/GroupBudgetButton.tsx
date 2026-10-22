import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import type { CategoryGroupEntity } from '@actual-app/core/types/models';

import type { CategoryMonthProps } from '#components/budget';
import { useGroupBudgetActions } from '#hooks/useGroupBudgetActions';
import { pushModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

export function GroupBudgetButton({
  group,
  month,
  onBudgetAction,
  children,
}: {
  group: CategoryGroupEntity;
  month: string;
  onBudgetAction: CategoryMonthProps['onBudgetAction'];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { actions } = useGroupBudgetActions(group, month, onBudgetAction);
  return (
    <Button
      variant="bare"
      style={{ paddingRight: 0 }}
      aria-label={t('Open budget menu for {{groupName}} group', {
        groupName: group.name,
      })}
      onPress={() =>
        dispatch(
          pushModal({
            modal: {
              name: 'envelope-group-budget-menu',
              options: { groupId: group.id, month, ...actions },
            },
          }),
        )
      }
    >
      {children}
    </Button>
  );
}
