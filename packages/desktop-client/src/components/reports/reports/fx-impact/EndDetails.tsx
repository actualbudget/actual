import { Trans } from 'react-i18next';

import { View } from '@actual-app/components/view';
import type {
  FxExchangeEnd,
  FxImpactResult,
} from '@actual-app/core/types/models';

import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';
import { NativeAmount } from '#components/reports/reports/fx-impact/NativeAmount';
import { Note } from '#components/reports/reports/fx-impact/Note';
import { RateDetails } from '#components/reports/reports/fx-impact/RateDetails';
import { Reasons } from '#components/reports/reports/fx-impact/Reasons';

import type { ResultAccount } from './types';

export function EndDetails({
  end,
  date,
  result,
  accounts,
}: {
  end: FxExchangeEnd;
  date: string;
  result: FxImpactResult;
  accounts: Map<string, ResultAccount>;
}) {
  const account = accounts.get(end.accountId);
  const currency = end.currency ?? result.budgetCurrency;
  const precision =
    end.currency === null ? result.basePrecision : (account?.precision ?? null);
  return (
    <View style={{ gap: 2 }}>
      <span>{account?.name ?? end.accountId}</span>
      <NativeAmount
        value={end.native}
        currency={currency}
        precision={precision}
      />
      {end.fee !== 0 && (
        <Note>
          <Trans>Fee</Trans>{' '}
          <NativeAmount
            value={end.fee}
            currency={currency}
            precision={precision}
          />{' '}
          <Trans>booked</Trans> <FxAmount value={end.feeBooked} />
        </Note>
      )}
      {end.currency === null ? (
        <Note>
          <Trans>No FX in the budget currency</Trans>
        </Note>
      ) : (
        <>
          <Note>
            <Trans>Realized</Trans> <FxAmount value={end.realized} />
            {', '}
            <Trans>fee FX</Trans> <FxAmount value={end.feeRealized} />
          </Note>
          <RateDetails
            rate={end.referenceRate}
            date={date}
            currency={end.currency}
            isEmpty={false}
          />
        </>
      )}
      <Reasons reasons={end.reasons} accounts={accounts} />
    </View>
  );
}
