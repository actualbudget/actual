import { Select } from '@actual-app/components/select';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';

import { useLocale } from '#hooks/useLocale';

type DayMonthSelectProps = {
  // 'MM-dd'
  value: string;
  onChange: (value: string) => void;
};

export function DayMonthSelect({ value, onChange }: DayMonthSelectProps) {
  const locale = useLocale();
  const [month, day] = value.split('-');

  return (
    <View style={{ flexDirection: 'row', gap: 5 }}>
      <Select
        value={day}
        onChange={newDay => onChange(`${month}-${newDay}`)}
        options={getDaysInMonth(month).map(d => [d, String(Number(d))])}
      />
      <Select
        value={month}
        onChange={newMonth => {
          // Clamp the day so that e.g. 31 Jan -> Feb becomes 28 Feb
          const days = getDaysInMonth(newMonth);
          onChange(`${newMonth}-${days.includes(day) ? day : days.at(-1)}`);
        }}
        options={Array.from({ length: 12 }, (_, i) => {
          const m = String(i + 1).padStart(2, '0');
          return [m, monthUtils.format(`2017-${m}`, 'MMMM', locale)];
        })}
      />
    </View>
  );
}

// Uses a non-leap year so the chosen day exists every year
function getDaysInMonth(month: string) {
  const lastDay = Number(monthUtils.lastDayOfMonth(`2017-${month}`).slice(8));
  return Array.from({ length: lastDay }, (_, i) =>
    String(i + 1).padStart(2, '0'),
  );
}
