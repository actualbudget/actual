import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { View } from '@actual-app/components/view';
import type { PocketMonth } from '@actual-app/core/server/budget/pocket-readers';

import { NativeAmount } from '#components/budget/NativeAmount';
import { PocketBudgetInput } from '#components/budget/PocketBudgetInput';
import {
  useOpenPocket,
  usePocketLabels,
  useSlotName,
} from '#components/budget/pocketDisplay';
import { PocketLabels } from '#components/budget/PocketLabels';
import { Field } from '#components/table';
import type { PocketBacking } from '#hooks/useCategoryPockets';

import { fieldStyle, monthStyle } from './pocketRowShared';

/** A currency slot's month in native units, with its state labels. */
export function PocketSlotMonth({
  categoryId,
  categoryName,
  month,
  pocket,
  backing,
}: {
  categoryId: string;
  categoryName: string;
  month: string;
  pocket: PocketMonth;
  backing: PocketBacking | undefined;
}) {
  const { t } = useTranslation();
  const name = useSlotName(categoryName, pocket.currency, month);
  const labels = usePocketLabels(pocket, backing);
  const openPocket = useOpenPocket();
  const native = (value: number | null) => (
    <NativeAmount
      value={value}
      currency={pocket.currency}
      precision={pocket.precision}
    />
  );
  return (
    <View role="group" aria-label={name} style={monthStyle(month)}>
      <Field name="budgeted" width="flex" style={fieldStyle('budgeted')}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <PocketLabels labels={labels} />
          <PocketBudgetInput pocket={pocket} month={month} name={name} />
        </View>
      </Field>
      <Field name="spent" width="flex" style={fieldStyle('spent')}>
        {native(pocket.spent)}
      </Field>
      <Field name="balance" width="flex" style={fieldStyle('balance')}>
        <Button
          variant="bare"
          aria-label={t('Details and actions for {{name}}', { name })}
          onPress={() => openPocket(categoryId, pocket.id, month)}
          style={{ justifyContent: 'flex-end', width: '100%', padding: 0 }}
        >
          {native(pocket.balance)}
        </Button>
      </Field>
    </View>
  );
}
