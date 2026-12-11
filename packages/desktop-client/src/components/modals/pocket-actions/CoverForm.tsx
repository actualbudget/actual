import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { send } from '@actual-app/core/platform/client/connection';
import type { PocketMonth } from '@actual-app/core/server/budget/pocket-readers';

import { ActionForm } from '#components/modals/pocket-actions/ActionForm';
import { AmountField } from '#components/modals/pocket-actions/AmountField';
import { SelectField } from '#components/modals/pocket-actions/SelectField';
import { useCategories } from '#hooks/useCategories';
import { useSyncedPref } from '#hooks/useSyncedPref';

import { requestAmount } from './requestAmount';
import { useSameCurrencySlots } from './useSameCurrencySlots';
import { useStatusMessage } from './useStatusMessage';

export function CoverForm({
  pocket,
  month,
  onDone,
}: {
  pocket: PocketMonth;
  month: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const message = useStatusMessage();
  const [budgetCurrency] = useSyncedPref('defaultCurrencyCode');
  const { data: categories } = useCategories();
  const slots = useSameCurrencySlots(pocket, month);
  const { currency, precision } = pocket;
  const [native, setNative] = useState(() =>
    requestAmount(-(pocket.balance ?? 0), currency, precision),
  );
  const [from, setFrom] = useState('to-budget');
  // Asked for only when no exchange rate converts the covered amount.
  const [needsBase, setNeedsBase] = useState(false);
  const [base, setBase] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sameCurrency = slots.some(slot => slot.id === from);

  return (
    <ActionForm
      name={t('Cover {{currency}} overspending', { currency })}
      error={error}
      onSubmit={async () => {
        if (!native) return;
        const result = await send('budget/pocket-transfer', {
          month,
          from,
          to: pocket.id,
          ...(sameCurrency
            ? { amount: native }
            : {
                ...(needsBase && base !== null && { amount: base }),
                destinationAmount: native,
              }),
        });
        if (result.status === 'rate-unavailable') {
          setNeedsBase(true);
          setError(
            t(
              'No exchange rate is available for this date. Enter the amount in {{currency}}.',
              { currency: budgetCurrency || t('the budget currency') },
            ),
          );
          return;
        }
        const text = message(result);
        if (text) setError(text);
        else onDone();
      }}
    >
      <AmountField
        label={t('Amount ({{currency}})', { currency })}
        currency={currency}
        precision={precision}
        initial={native?.amount}
        onChange={(value, entered) =>
          setNative(requestAmount(value, currency, entered))
        }
      />
      <SelectField label={t('From')} value={from} onChange={setFrom}>
        <option value="to-budget">{t('To Budget')}</option>
        {categories?.list
          .filter(c => !c.is_income && !c.tombstone)
          .map(c => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        {slots.map(slot => (
          <option key={slot.id} value={slot.id}>
            {t('{{category}} ({{currency}})', {
              category: slot.label,
              currency,
            })}
          </option>
        ))}
      </SelectField>
      {needsBase && (
        <AmountField
          label={t('Amount ({{currency}})', { currency: budgetCurrency })}
          onChange={setBase}
        />
      )}
      <Button type="submit" isDisabled={!native}>
        <Trans>Cover</Trans>
      </Button>
    </ActionForm>
  );
}
