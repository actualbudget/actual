import { Trans } from 'react-i18next';

import type { FxAccountMonth, FxTotal } from '@actual-app/core/types/models';

import { FxAmount } from '#components/reports/reports/fx-impact/FxAmount';
import { Note } from '#components/reports/reports/fx-impact/Note';

import { cellStyle } from './styles';

export function ChangeCells({ values }: { values: FxTotal | FxAccountMonth }) {
  return (
    <>
      <td style={cellStyle}>
        <FxAmount value={values.realized} />
        <Note>
          <Trans>Fee FX</Trans> <FxAmount value={values.feeRealized} />
        </Note>
      </td>
      {[
        values.unrealized,
        values.carry,
        values.settlement,
        values.gap,
        values.feeExpense,
        values.closing.unrealized,
      ].map((value, index) => (
        <td key={index} style={cellStyle}>
          <FxAmount value={value} />
        </td>
      ))}
    </>
  );
}
