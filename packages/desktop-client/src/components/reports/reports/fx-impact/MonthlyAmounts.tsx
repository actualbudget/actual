import { theme } from '@actual-app/components/theme';
import type { FxTotal } from '@actual-app/core/types/models';

import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';

import { cellStyle } from './styles';

export function MonthlyAmounts({ total }: { total: FxTotal }) {
  return [total.realized, total.unrealized].map((value, index) => (
    <td
      key={index}
      style={{
        ...cellStyle,
        textAlign: 'end',
        color:
          value === null || value === 0
            ? theme.pageText
            : value > 0
              ? theme.reportsNumberPositive
              : theme.reportsNumberNegative,
      }}
    >
      <FxAmount value={value} />
    </td>
  ));
}
