import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, FocusEventHandler, Ref } from 'react';

import { Input } from '@actual-app/components/input';
import { evalArithmetic } from '@actual-app/core/shared/arithmetic';
import { getNumberFormat } from '@actual-app/core/shared/util';

import { useFormat } from '#hooks/useFormat';
import { useMergedRefs } from '#hooks/useMergedRefs';

type PercentInputProps = {
  id?: string;
  inputRef?: Ref<HTMLInputElement>;
  value?: number;
  onFocus?: FocusEventHandler<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  onChangeValue?: (value: string) => void;
  onUpdatePercent?: (percent: number) => void;
  style?: CSSProperties;
  focused?: boolean;
  disabled?: boolean;
  max?: number;
};

const clampToPercent = (value: number, max: number) =>
  Math.max(Math.min(value, max), 0);

export function PercentInput({
  id,
  inputRef,
  value: initialValue = 0,
  onFocus,
  onBlur,
  onChangeValue,
  onUpdatePercent,
  style,
  focused,
  disabled = false,
  max = 100,
}: PercentInputProps) {
  const format = useFormat();

  const [isFocused, setIsFocused] = useState(focused ?? false);
  const [value, setValue] = useState(() =>
    format(clampToPercent(initialValue, max), 'percentage'),
  );

  useEffect(() => {
    const clamped = clampToPercent(initialValue, max);
    if (clamped !== initialValue) {
      onUpdatePercent?.(clamped);
    }
    // drop the symbol while editing so the value can be edited freely;
    // use the configured decimal separator so the input filter does not
    // strip it from an existing fractional value (e.g. '12.5' in
    // space-comma format becoming '125' on the next keystroke)
    const { decimalSeparator } = getNumberFormat();
    setValue(
      isFocused
        ? String(clamped).replace('.', decimalSeparator)
        : format(clamped, 'percentage'),
    );
  }, [initialValue, max, isFocused, onUpdatePercent, format]);

  const ref = useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(inputRef, ref);

  useEffect(() => {
    if (focused) {
      ref.current?.focus();
    }
  }, [focused]);

  function onInputTextChange(val: string) {
    // Keep the decimal separator for the configured number format, e.g.
    // ',' in dot-comma/space-comma, so '12,5' is not read as '125'.
    // Normalize a pasted '.' decimal (e.g. '12.5%') to ',' first, unless
    // a ',' is already present, in which case '.' is a thousands
    // separator (dot-comma '1.000,33') and the filter below drops it.
    // Likewise, when '.' is the configured thousands separator, a pasted
    // grouping like '1.000' is one thousand, not a decimal, so leave it
    // for the filter to drop the '.' instead of normalizing it to '1,000'.
    const { decimalSeparator, thousandsSeparator } = getNumberFormat();
    const isThousandsGrouping =
      thousandsSeparator === '.' && /^\d{1,3}(\.\d{3})+%?$/.test(val.trim());
    const normalized =
      decimalSeparator === ',' && !val.includes(',') && !isThousandsGrouping
        ? val.replace('.', ',')
        : val;
    const number = normalized.replace(
      decimalSeparator === ',' ? /[^0-9,]/g : /[^0-9.]/g,
      '',
    );
    setValue(number);
    onChangeValue?.(number);
  }

  function fireUpdate() {
    const clamped = clampToPercent(
      evalArithmetic(value.replace('%', ''), 0) ?? 0,
      max,
    );
    onUpdatePercent?.(clamped);
    return clamped;
  }

  function onInputFocus(e: FocusEvent<HTMLInputElement>) {
    setIsFocused(true);
    onFocus?.(e);
  }

  function onInputBlur(e: FocusEvent<HTMLInputElement>) {
    if (!ref.current?.contains(e.relatedTarget)) {
      const clamped = fireUpdate();
      setIsFocused(false);
      setValue(format(clamped, 'percentage'));
    }
    onBlur?.(e);
  }

  return (
    <Input
      id={id}
      ref={mergedRef}
      inputMode="decimal"
      value={value}
      disabled={disabled}
      style={{ flex: 1, alignItems: 'stretch', ...style }}
      onEnter={fireUpdate}
      onChangeValue={onInputTextChange}
      onBlur={onInputBlur}
      onFocus={onInputFocus}
    />
  );
}
