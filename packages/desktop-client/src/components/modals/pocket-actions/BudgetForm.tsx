import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { send } from '@actual-app/core/platform/client/connection';
import type { PocketMonth } from '@actual-app/core/server/budget/pocket-readers';

import { ActionForm } from '#components/modals/pocket-actions/ActionForm';
import { AmountField } from '#components/modals/pocket-actions/AmountField';

import { requestAmount } from './requestAmount';
import { useStatusMessage } from './useStatusMessage';

export function BudgetForm({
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
  const { currency, precision } = pocket;
  // The amount keeps the encoding it was read or typed at, whatever later
  // refreshes do to the slot's display precision.
  const [amount, setAmount] = useState(() =>
    requestAmount(pocket.budgeted, currency, precision),
  );
  const [error, setError] = useState<string | null>(null);

  return (
    <ActionForm
      name={t('Edit {{currency}} budget', { currency })}
      error={error}
      onSubmit={async () => {
        if (amount === null) return;
        const result = await send('budget/pocket-budget-set', {
          month,
          pocketId: pocket.id,
          ...amount,
        });
        const text = message(result);
        if (text) setError(text);
        else onDone();
      }}
    >
      <AmountField
        label={t('Budgeted ({{currency}})', { currency })}
        currency={currency}
        precision={precision}
        initial={pocket.budgeted}
        onChange={(value, entered) =>
          setAmount(requestAmount(value, currency, entered))
        }
      />
      <Button type="submit" isDisabled={amount === null}>
        <Trans>Save budget</Trans>
      </Button>
    </ActionForm>
  );
}
