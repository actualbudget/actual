import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import type { PocketMonth } from '@actual-app/core/server/budget/pocket-readers';
import * as monthUtils from '@actual-app/core/shared/months';
import type { CategoryEntity } from '@actual-app/core/types/models';

import { NativeAmount } from '#components/budget/NativeAmount';
import { PocketBudgetInput } from '#components/budget/PocketBudgetInput';
import {
  useOpenPocket,
  usePocketLabels,
  useSlotName,
} from '#components/budget/pocketDisplay';
import { PocketLabels } from '#components/budget/PocketLabels';
import { AmountColumns } from '#components/mobile/budget/AmountColumns';
import type { Columns } from '#components/mobile/budget/AmountColumns';
import type { PocketBacking } from '#hooks/useCategoryPockets';

import { ROW_HEIGHT } from './BudgetTable';

export function childRowStyle(month: string): CSSProperties {
  return {
    minHeight: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 5,
    borderBottomWidth: 1,
    borderColor: theme.tableBorder,
    backgroundColor: monthUtils.isCurrentMonth(month)
      ? theme.budgetCurrentMonth
      : theme.budgetOtherMonth,
  };
}

export const labelStyle: CSSProperties = {
  ...styles.smallText,
  color: theme.pageTextSubdued,
};

export function PocketSlotRow({
  category,
  month,
  pocket,
  backing,
  ...columns
}: Columns & {
  category: CategoryEntity;
  month: string;
  pocket: PocketMonth;
  backing: PocketBacking | undefined;
}) {
  const { t } = useTranslation();
  const name = useSlotName(category.name, pocket.currency, month);
  const labels = usePocketLabels(pocket, backing);
  const openPocket = useOpenPocket();
  const native = (value: number | null) => (
    <NativeAmount
      value={value}
      currency={pocket.currency}
      precision={pocket.precision}
      style={styles.smallText}
    />
  );
  return (
    <View
      role="group"
      aria-label={name}
      style={{
        ...childRowStyle(month),
        width: '100%',
        borderRadius: 0,
        opacity: pocket.hidden ? 0.5 : undefined,
      }}
    >
      <View style={{ alignItems: 'flex-start' }}>
        <Text style={labelStyle}>{pocket.currency}</Text>
        <PocketLabels labels={labels} />
      </View>
      <AmountColumns
        {...columns}
        amounts={[
          <PocketBudgetInput pocket={pocket} month={month} name={name} />,
          native(pocket.spent),
          <Button
            variant="bare"
            aria-label={t('Details and actions for {{name}}', { name })}
            onPress={() => openPocket(category.id, pocket.id, month)}
            style={{ padding: 0, justifyContent: 'flex-end' }}
          >
            {native(pocket.balance)}
          </Button>,
        ]}
      />
    </View>
  );
}
