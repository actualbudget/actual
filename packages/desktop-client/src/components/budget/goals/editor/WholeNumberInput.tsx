import { useState } from 'react';

import { Input } from '@actual-app/components/input';
import type { InputProps } from '@actual-app/components/input';

type WholeNumberInputProps = Omit<
  InputProps,
  'type' | 'value' | 'min' | 'step' | 'onChange' | 'onChangeValue' | 'onBlur'
> & {
  value: number;
  min: number;
  onChangeNumber: (value: number) => void;
};

/**
 * Reports every valid number as it is entered. Text that isn't valid yet, such
 * as an emptied field, stays visible until the field loses focus.
 */
export function WholeNumberInput({
  value,
  min,
  onChangeNumber,
  ...props
}: WholeNumberInputProps) {
  const [invalidText, setInvalidText] = useState<string | null>(null);

  const onChangeValue = (text: string) => {
    const parsed = Math.trunc(Number(text));
    if (text.trim() === '' || !(parsed >= min)) {
      setInvalidText(text);
      return;
    }
    setInvalidText(null);
    if (parsed !== value) {
      onChangeNumber(parsed);
    }
  };

  return (
    <Input
      {...props}
      type="number"
      min={min}
      step={1}
      value={invalidText ?? String(value)}
      onChangeValue={onChangeValue}
      onBlur={() => setInvalidText(null)}
    />
  );
}
