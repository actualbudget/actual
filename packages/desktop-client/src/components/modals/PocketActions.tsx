import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';

import { BudgetForm } from '#components/modals/pocket-actions/BudgetForm';
import { CoverForm } from '#components/modals/pocket-actions/CoverForm';
import { TransferForm } from '#components/modals/pocket-actions/TransferForm';

import type { PocketActionsProps } from './pocket-actions/types';
import { PocketRepairs } from './PocketRepairs';

/**
 * A currency slot's actions (MC-10.5): its native budget, rollover from
 * this month, transfers, covering overspending and finalizing pending
 * budget-currency equivalents, then its deletion and repairs (MC-10.6).
 * Every native amount is sent with the encoding the slot was read at.
 */
export function PocketActions({
  pocket,
  categoryId,
  month,
  onDone,
}: PocketActionsProps) {
  const { t } = useTranslation();
  const own = pocket.lanes.find(lane => lane.kind === 'own');
  const pending = pocket.lanes.filter(
    lane =>
      lane.budgeted !== 0 && lane.budgetedBase === null && lane.captureDate,
  );
  const [stillPending, setStillPending] = useState<number | null>(null);

  return (
    <View style={{ gap: 12 }}>
      <BudgetForm pocket={pocket} month={month} onDone={onDone} />
      <Button
        onPress={async () => {
          await send('budget/set-carryover', {
            startMonth: month,
            category: pocket.id,
            flag: !own?.carryover,
          });
          onDone();
        }}
      >
        {own?.carryover ? t('Turn rollover off') : t('Turn rollover on')}
      </Button>
      <TransferForm
        pocket={pocket}
        categoryId={categoryId}
        month={month}
        onDone={onDone}
      />
      {pocket.balance !== null && pocket.balance < 0 && (
        <CoverForm pocket={pocket} month={month} onDone={onDone} />
      )}
      {pending.length > 0 && (
        <Button
          onPress={async () => {
            const result = await send('budget/pockets-finalize', {
              cells: pending.map(lane => ({ month, laneId: lane.laneId })),
            });
            if (result.pending.length === 0) {
              onDone();
            } else {
              setStillPending(result.pending.length);
            }
          }}
        >
          <Trans>Finalize pending assignments</Trans>
        </Button>
      )}
      {stillPending !== null && (
        <Text role="status">
          {t(
            '{{count}} assignment is still pending: no exchange rate for its date.',
            { count: stillPending },
          )}
        </Text>
      )}
      <PocketRepairs
        pocket={pocket}
        categoryId={categoryId}
        month={month}
        onDone={onDone}
      />
    </View>
  );
}
