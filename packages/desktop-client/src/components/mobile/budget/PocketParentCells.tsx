import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { View } from '@actual-app/components/view';
import type { CategoryPocketsMonth } from '@actual-app/core/server/budget/pocket-readers';

import { Amount } from '#components/budget/pocketDisplay';
import { AmountColumns } from '#components/mobile/budget/AmountColumns';
import type { Columns } from '#components/mobile/budget/AmountColumns';

/** A category with pockets: its totals in the budget currency, read only. */
export function PocketParentCells({
  entry,
  ...columns
}: Columns & { entry: CategoryPocketsMonth }) {
  const { t } = useTranslation();
  return (
    <View role="group" aria-label={t('Category totals in the budget currency')}>
      <AmountColumns
        {...columns}
        amounts={[
          <Amount value={entry.budgeted} style={amountStyle} />,
          <Amount value={entry.spent} style={amountStyle} />,
          <Amount value={entry.balance} style={amountStyle} />,
        ]}
      />
    </View>
  );
}

const amountStyle: CSSProperties = { ...styles.smallText, fontWeight: 600 };
