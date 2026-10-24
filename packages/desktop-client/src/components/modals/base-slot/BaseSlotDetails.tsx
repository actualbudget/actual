import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import { useQuery } from '@tanstack/react-query';

import { Amount } from '#components/budget/pocketDisplay';
import { BaseLaneRepair } from '#components/modals/base-slot/BaseLaneRepair';
import { BaseSlotDetailRow } from '#components/modals/base-slot/BaseSlotDetailRow';
import { useCategories } from '#hooks/useCategories';
import { useLocale } from '#hooks/useLocale';
import { useMetadataPref } from '#hooks/useMetadataPref';

export function BaseSlotDetails({
  categoryId,
  initialMonth,
  onDone,
}: {
  categoryId: string;
  initialMonth: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [budgetId] = useMetadataPref('id');
  const [month, setMonth] = useState(initialMonth);
  const { data: categories } = useCategories();
  const { data } = useQuery({
    // Under the pocket reads' key, so the same changes refresh it.
    queryKey: [
      'budget',
      'category-pockets',
      'base-lanes',
      budgetId,
      categoryId,
      month,
    ],
    queryFn: () =>
      send('budget/base-slot-lanes', { month, category: categoryId }),
    // A local read: it runs offline like the other pocket reads.
    networkMode: 'always',
  });
  const name = (id: string) =>
    categories?.list.find(c => c.id === id)?.name ?? t('Deleted category');
  const statuses = {
    live: null,
    retired: null,
    duplicate: t('Duplicate'),
    orphan: t('Orphan'),
    unresolved: t('Unresolved owner'),
  };

  return (
    <View style={{ padding: `0 ${spacing.lg}px`, gap: spacing.md }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Button
          variant="bare"
          onPress={() => setMonth(monthUtils.prevMonth(month))}
        >
          <Trans>Previous month</Trans>
        </Button>
        <Text style={{ fontWeight: 600 }}>
          {monthUtils.format(month, 'MMMM yyyy', locale)}
        </Text>
        <Button
          variant="bare"
          onPress={() => setMonth(monthUtils.nextMonth(month))}
        >
          <Trans>Next month</Trans>
        </Button>
      </View>
      {data && (
        <ul aria-label={t('Base budget lanes')} style={lanesStyle}>
          {data.lanes.map(lane => (
            <li key={lane.laneId} style={sectionStyle}>
              <Text style={{ fontWeight: 600 }}>
                {name(lane.originCategoryId)}
              </Text>
              <Text>
                {lane.kind === 'own' ? t('Own lane') : t('Inherited')}
              </Text>
              {statuses[lane.status] && <Text>{statuses[lane.status]}</Text>}
              <dl style={listStyle}>
                <BaseSlotDetailRow label={t('Budgeted')}>
                  <Amount value={lane.budgeted} />
                </BaseSlotDetailRow>
                <BaseSlotDetailRow label={t('Spent')}>
                  <Amount value={lane.spent} />
                </BaseSlotDetailRow>
                <BaseSlotDetailRow label={t('Balance')}>
                  <Amount value={lane.balance} />
                </BaseSlotDetailRow>
              </dl>
              {lane.carryover && (
                <Text>
                  <Trans>Rollover overspending</Trans>
                </Text>
              )}
              <BaseLaneRepair
                lane={lane}
                slotId={data.slotId}
                month={month}
                category={name(lane.originCategoryId)}
                onDone={onDone}
              />
            </li>
          ))}
        </ul>
      )}
    </View>
  );
}

const sectionStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  borderTop: `1px solid ${theme.tableBorder}`,
  paddingTop: spacing.sm,
} as const;

const listStyle = {
  margin: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
} as const;

const lanesStyle = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: spacing.sm,
} as const;
