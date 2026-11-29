import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

type PendingCaret = { digitsAfter: number; tail: number };

/**
 * Reformatting an input's value moves the caret to the end. The returned
 * function asks for the caret to go back in front of `digitsAfter` digits
 * once the reformatted value renders. Digits are counted back from `tail`
 * characters before the end, for text after the edit that stays unchanged.
 */
export function useDigitCaret(
  inputRef: RefObject<HTMLInputElement | null>,
): (digitsAfter: number, tail?: number) => void {
  const pending = useRef<PendingCaret | null>(null);
  // Re-render even when the formatted value is unchanged, so the caret is
  // still put back after the browser moved it
  const [, setRevision] = useState(0);

  // Runs after every render, but only acts when a caret is pending
  useLayoutEffect(() => {
    const input = inputRef.current;
    const target = pending.current;
    pending.current = null;
    if (!input || !target) return;

    let caret = input.value.length - target.tail;
    let digits = 0;
    while (caret > 0 && digits < target.digitsAfter) {
      caret--;
      if (/\d/.test(input.value[caret])) digits++;
    }
    // Keep the caret against the digit before it, so backspace removes that
    // digit rather than a separator that is only put back
    while (caret > 0 && /[^\d +\-*/^()]/.test(input.value[caret - 1])) {
      caret--;
    }
    input.setSelectionRange(caret, caret);
  });

  return (digitsAfter: number, tail = 0) => {
    pending.current = { digitsAfter, tail };
    setRevision(r => r + 1);
  };
}
