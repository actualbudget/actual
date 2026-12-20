import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { View } from '@actual-app/components/view';
import type {
  PocketWriteResult,
  RequestAmount,
} from '@actual-app/core/server/budget/pocket-flows';
import type {
  PocketLaneMonth,
  PocketMonth,
} from '@actual-app/core/server/budget/pocket-readers';

import { ActionForm } from '#components/modals/pocket-actions/ActionForm';
import { AmountField } from '#components/modals/pocket-actions/AmountField';
import { requestAmount } from '#components/modals/pocket-actions/requestAmount';
import { useStatusMessage } from '#components/modals/pocket-actions/useStatusMessage';

/**
 * Move inherited balance into the own lane, or re-entry of an amount
 * recorded in another currency. The amount keeps the encoding it was typed
 * at.
 */
export function AmountRepairForm({
  lane,
  pocket,
  category,
  reenter,
  onSubmit,
  onDone,
}: {
  lane: PocketLaneMonth;
  pocket: PocketMonth;
  category: string;
  reenter: boolean;
  onSubmit: (
    amount: RequestAmount,
  ) => Promise<PocketWriteResult | { status: 'not-mismatched' }>;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const message = useStatusMessage();
  const { currency, precision } = pocket;
  const [amount, setAmount] = useState<RequestAmount | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <ActionForm
      name={
        reenter
          ? t('Re-enter {{category}} amount', { category })
          : t('Move from {{category}}', { category })
      }
      error={error}
      onSubmit={async () => {
        if (amount === null) return;
        const result = await onSubmit(amount);
        const text =
          result.status === 'not-mismatched'
            ? t('This amount is already recorded in its currency.')
            : message(result);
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
      <Button type="submit" isDisabled={amount === null}>
        {reenter ? (
          <Trans>Save amount</Trans>
        ) : (
          <Trans>Move to this slot</Trans>
        )}
      </Button>
      {lane.status === 'retired' && !reenter && <View />}
    </ActionForm>
  );
}
