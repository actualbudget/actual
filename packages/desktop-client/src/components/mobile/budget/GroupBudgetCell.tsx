import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import type { CategoryGroupEntity } from '@actual-app/core/types/models';
import { AutoTextSize } from 'auto-text-size';

import type { CategoryMonthProps } from '#components/budget';
import { makeAmountGrey } from '#components/budget/util';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { CellValue } from '#components/spreadsheet/CellValue';
import { useFormat } from '#hooks/useFormat';
import { useGroupBudgetActions } from '#hooks/useGroupBudgetActions';
import { usePrivacyMode } from '#hooks/usePrivacyMode';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { pushModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';
import type { Binding } from '#spreadsheet';

type GroupBudgetCellProps = {
  binding: Binding<'envelope-budget' | 'tracking-budget', 'group-budget'>;
  group: CategoryGroupEntity;
  month: string;
  columnWidth: string;
  onBudgetAction: CategoryMonthProps['onBudgetAction'];
};

export function GroupBudgetCell({
  binding,
  group,
  month,
  columnWidth,
  onBudgetAction,
}: GroupBudgetCellProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const format = useFormat();
  const privacyMode = usePrivacyMode();
  const { actions, onCopyUntilYearEnd } = useGroupBudgetActions(
    group,
    month,
    onBudgetAction,
  );
  const [budgetType = 'envelope'] = useSyncedPref('budgetType');

  const onOpenGroupBudgetMenu = () => {
    const sharedOptions = {
      groupId: group.id,
      month,
      ...actions,
    };

    if (budgetType === 'envelope') {
      dispatch(
        pushModal({
          modal: {
            name: 'envelope-group-budget-menu',
            options: sharedOptions,
          },
        }),
      );
    } else {
      dispatch(
        pushModal({
          modal: {
            name: 'tracking-group-budget-menu',
            options: {
              ...sharedOptions,
              onCopyUntilYearEnd,
            },
          },
        }),
      );
    }
  };

  return (
    <CellValue<'envelope-budget' | 'tracking-budget', 'group-budget'>
      binding={binding}
      type="financial"
    >
      {({ type, value }) => (
        <Button
          variant="bare"
          style={{
            maxWidth: columnWidth,
            paddingRight: 0,
            ...makeAmountGrey(value),
          }}
          onPress={onOpenGroupBudgetMenu}
          aria-label={
            privacyMode
              ? t('Open budget menu for {{groupName}} group', {
                  groupName: group.name,
                })
              : t(
                  'Open budget menu for {{groupName}} group, budgeted {{amount}}',
                  {
                    groupName: group.name,
                    amount: format(value, type),
                  },
                )
          }
        >
          <PrivacyFilter>
            <AutoTextSize
              key={value}
              as={Text}
              minFontSizePx={6}
              maxFontSizePx={12}
              mode="oneline"
              style={{
                ...styles.tnum,
                maxWidth: columnWidth,
                textAlign: 'right',
                fontSize: 12,
                fontWeight: '500',
              }}
            >
              {format(value, type)}
            </AutoTextSize>
          </PrivacyFilter>
        </Button>
      )}
    </CellValue>
  );
}
