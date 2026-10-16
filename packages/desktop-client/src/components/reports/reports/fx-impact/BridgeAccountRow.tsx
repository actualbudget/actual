import { Trans } from 'react-i18next';

import { View } from '@actual-app/components/view';
import type { FxBridgeAccount } from '@actual-app/core/types/models';

import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';
import { RateDetails } from '#components/reports/reports/fx-impact/RateDetails';

import { cellStyle, rowHeaderStyle } from './styles';
import type { ResultAccount } from './types';
import { useFormatDate } from './useFormatDate';
import { useReasonLabels } from './useReasonLabels';

export function BridgeAccountRow({
  row,
  accounts,
}: {
  row: FxBridgeAccount;
  accounts: Map<string, ResultAccount>;
}) {
  const formatDate = useFormatDate();
  const account = accounts.get(row.accountId);
  const reasons = useReasonLabels();
  return (
    <tr>
      <th scope="row" style={{ ...rowHeaderStyle, paddingLeft: 30 }}>
        {account?.name ?? row.accountId}
      </th>
      <td style={cellStyle}>
        <FxAmount value={row.posted} />
      </td>
      <td style={cellStyle}>
        <View style={{ gap: 2 }}>
          {row.covers.length > 0 && (
            <span>
              <Trans>
                Covers {{ dates: row.covers.map(formatDate).join(', ') }}
              </Trans>
            </span>
          )}
          {row.unavailableReason && (
            <span>{reasons[row.unavailableReason]}</span>
          )}
          {row.stale && (
            <span>
              <Trans>Includes rows recorded in an earlier currency</Trans>
            </span>
          )}
          <RateDetails
            rate={row.rate}
            date={row.closeDate}
            currency={account?.currency ?? ''}
            isEmpty={row.closing === 0}
          />
        </View>
      </td>
      <td style={cellStyle}>
        <FxAmount value={row.broughtForward} />
      </td>
    </tr>
  );
}
