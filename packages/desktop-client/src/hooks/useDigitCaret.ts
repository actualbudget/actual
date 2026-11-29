import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

export function getInputType(event: Event) {
  return event instanceof InputEvent ? event.inputType : '';
}

type CaretRange = {
  /** Characters at the start that the reformat left unchanged */
  head?: number;
  /** Characters at the end that the reformat left unchanged */
  tail?: number;
  /** The edit was a forward delete, so the caret stays after separators */
  isForward?: boolean;
};

type PendingCaret = Required<CaretRange> & { digitsAfter: number };

/**
 * Reformatting an input's value moves the caret to the end. The returned
 * function asks for the caret to go back in front of `digitsAfter` digits of
 * the reformatted part once it renders.
 */
export function useDigitCaret(
  inputRef: RefObject<HTMLInputElement | null>,
): (digitsAfter: number, range?: CaretRange) => void {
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

    const { value } = input;
    let caret = value.length - target.tail;
    let digits = 0;
    while (caret > target.head && digits < target.digitsAfter) {
      caret--;
      if (/\d/.test(value[caret])) digits++;
    }
    // Keep the caret against the digit before it, so backspace removes that
    // digit rather than a separator that is only put back. Forward delete
    // needs the caret after the separator for the same reason.
    while (
      !target.isForward &&
      caret > target.head &&
      /\D/.test(value[caret - 1])
    ) {
      caret--;
    }
    input.setSelectionRange(caret, caret);
  });

  return (digitsAfter, { head = 0, tail = 0, isForward = false } = {}) => {
    pending.current = { digitsAfter, head, tail, isForward };
    setRevision(r => r + 1);
  };
}
