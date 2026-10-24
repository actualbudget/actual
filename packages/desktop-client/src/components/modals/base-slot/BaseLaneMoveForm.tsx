import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { send } from '@actual-app/core/platform/client/connection';

import { ActionForm } from '#components/modals/pocket-actions/ActionForm';
import { AmountField } from '#components/modals/pocket-actions/AmountField';
import { useStatusMessage } from '#components/modals/pocket-actions/useStatusMessage';
import { useSyncedPref } from '#hooks/useSyncedPref';

/** Move inherited balance: a budget-currency integer into the own lane. */
export function BaseLaneMoveForm({
  slotId,
  laneId,
  month,
  category,
  onDone,
}: {
  slotId: string;
  laneId: string;
  month: string;
  category: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const message = useStatusMessage();
  const [budgetCurrency = ''] = useSyncedPref('defaultCurrencyCode');
  const [amount, setAmount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <ActionForm
      name={t('Move from {{category}}', { category })}
      error={error}
      onSubmit={async () => {
        if (amount === null) return;
        const result = await send('budget/pocket-move-inherited', {
          month,
          slotId,
          laneId,
          amount,
        });
        const text = message(result);
        if (text) setError(text);
        else onDone();
      }}
    >
      <AmountField
        label={t('Amount ({{currency}})', { currency: budgetCurrency })}
        onChange={setAmount}
      />
      <Button type="submit" isDisabled={amount === null}>
        <Trans>Move to this slot</Trans>
      </Button>
    </ActionForm>
  );
}
