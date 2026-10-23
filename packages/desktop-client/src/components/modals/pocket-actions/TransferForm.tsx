import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { send } from '@actual-app/core/platform/client/connection';
import type { RequestAmount } from '@actual-app/core/server/budget/pocket-flows';

import { ActionForm } from '#components/modals/pocket-actions/ActionForm';
import { AmountField } from '#components/modals/pocket-actions/AmountField';
import { SelectField } from '#components/modals/pocket-actions/SelectField';

import { requestAmount } from './requestAmount';
import type { PocketActionsProps } from './types';
import { useSameCurrencySlots } from './useSameCurrencySlots';
import { useStatusMessage } from './useStatusMessage';

export function TransferForm({ pocket, month, onDone }: PocketActionsProps) {
  const { t } = useTranslation();
  const message = useStatusMessage();
  const slots = useSameCurrencySlots(pocket, month);
  const [amount, setAmount] = useState<RequestAmount | null>(null);
  const [to, setTo] = useState('to-budget');
  const [error, setError] = useState<string | null>(null);
  const { currency, precision } = pocket;

  return (
    <ActionForm
      name={t('Transfer {{currency}}', { currency })}
      error={error}
      onSubmit={async () => {
        if (amount === null) return;
        const result = await send('budget/pocket-transfer', {
          month,
          from: pocket.id,
          to,
          amount,
        });
        const text = message(result);
        if (text) setError(text);
        else onDone();
      }}
    >
      <AmountField
        label={t('Amount ({{currency}})', { currency })}
        currency={currency}
        precision={precision}
        onChange={(value, entered) =>
          setAmount(requestAmount(value, currency, entered))
        }
      />
      <SelectField label={t('To')} value={to} onChange={setTo}>
        <option value="to-budget">{t('To Budget')}</option>
        {slots.map(slot => (
          <option key={slot.id} value={slot.id}>
            {t('{{category}} ({{currency}})', {
              category: slot.label,
              currency,
            })}
          </option>
        ))}
      </SelectField>
      <Button type="submit" isDisabled={amount === null}>
        <Trans>Transfer</Trans>
      </Button>
    </ActionForm>
  );
}
