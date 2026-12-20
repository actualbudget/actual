import { ReservationRow } from '#components/fx/ReservationRow';

import { listStyle } from './reservationDetailsShared';
import type { Amount } from './reservationDetailsShared';

export function ReservationFigures({
  rows,
  amount,
}: {
  rows: Array<{ label: string; value: number | null }>;
  amount: Amount;
}) {
  return (
    <dl style={listStyle}>
      {rows.map(row => (
        <ReservationRow key={row.label} label={row.label}>
          {amount(row.value)}
        </ReservationRow>
      ))}
    </dl>
  );
}
