import { useState } from 'react';

import { Input } from '@actual-app/components/input';
import { Text } from '@actual-app/components/text';

import { useFormat } from '#hooks/useFormat';

export function PocketAmountInput({
  label,
  initial,
  onChange,
}: {
  label: string;
  initial?: number | null;
  /** The parsed integer and the precision it was parsed at, together. */
  onChange: (value: number | null, precision: number) => void;
}) {
  const format = useFormat();
  const [text, setText] = useState(
    initial == null ? '' : format.forEdit(initial),
  );
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Text>{label}</Text>
      <Input
        value={text}
        inputMode="decimal"
        onChangeValue={value => {
          setText(value);
          onChange(format.fromEdit(value), format.precision);
        }}
      />
    </label>
  );
}
