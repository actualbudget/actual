import { useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';
import type { CategoryPocketsMonth } from '@actual-app/core/server/budget/pocket-readers';

import { Amount } from '#components/budget/pocketDisplay';
import { Field } from '#components/table';

import { amountFields, fieldStyle, monthStyle } from './pocketRowShared';

/** A category with pockets: its totals in the budget currency, read only. */
export function PocketParentMonth({
  entry,
  month,
}: {
  entry: CategoryPocketsMonth;
  month?: string;
}) {
  const { t } = useTranslation();
  return (
    <View
      role="group"
      aria-label={t('Category totals in the budget currency')}
      style={month ? monthStyle(month) : { flex: 1, flexDirection: 'row' }}
    >
      {amountFields.map(name => (
        <Field key={name} name={name} width="flex" style={fieldStyle(name)}>
          <Amount value={entry[name]} style={{ fontWeight: 600 }} />
        </Field>
      ))}
    </View>
  );
}
