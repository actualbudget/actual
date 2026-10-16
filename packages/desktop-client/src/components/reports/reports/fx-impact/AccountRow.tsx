import type { FxAccountMonth } from '@actual-app/core/types/models';

import { ChangeCells } from '#components/reports/reports/fx-impact/ChangeCells';
import { RateDetails } from '#components/reports/reports/fx-impact/RateDetails';
import { Reasons } from '#components/reports/reports/fx-impact/Reasons';

import { cellStyle, rowHeaderStyle } from './styles';
import type { ResultAccount } from './types';

export function AccountRow({
  row,
  closeDate,
  accounts,
}: {
  row: FxAccountMonth;
  closeDate: string;
  accounts: Map<string, ResultAccount>;
}) {
  const account = accounts.get(row.accountId);
  return (
    <tr>
      <th scope="row" style={{ ...rowHeaderStyle, paddingLeft: 30 }}>
        {account?.name ?? row.accountId}
        <Reasons reasons={row.reasons} accounts={accounts} />
      </th>
      <ChangeCells values={{ ...row, closing: row.closing }} />
      <td style={cellStyle}>
        <RateDetails
          rate={row.closing.rate}
          date={closeDate}
          currency={account?.currency ?? ''}
          isEmpty={row.closing.native === 0}
        />
      </td>
    </tr>
  );
}
