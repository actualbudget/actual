import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

/**
 * Reformatting an input's value moves the caret to the end. The returned
 * function puts it at the given position once the new value has rendered.
 */
export function useCaretAfterRender(
  inputRef: RefObject<HTMLInputElement | null>,
) {
  // A new object each time, so the effect runs even when the reformatted
  // value is unchanged and only the caret has to be put back
  const [pending, setPending] = useState<{ caret: number } | null>(null);

  useLayoutEffect(() => {
    if (pending) {
      inputRef.current?.setSelectionRange(pending.caret, pending.caret);
    }
  }, [inputRef, pending]);

  return (caret: number) => setPending({ caret });
}

export function getInputType(event: Event) {
  return event instanceof InputEvent ? event.inputType : '';
}

/** The caret position in `text` that has `digitsAfter` digits after it */
export function caretBeforeDigits(
  text: string,
  digitsAfter: number,
  inputType: string,
) {
  let caret = text.length;
  let digits = 0;
  while (caret > 0 && digits < digitsAfter) {
    caret--;
    if (/\d/.test(text[caret])) digits++;
  }
  // Keep the caret against the digit before it, so backspace removes that
  // digit rather than a separator that is only put back. Forward delete
  // needs the caret after the separator for the same reason.
  if (inputType !== 'deleteContentForward') {
    while (caret > 0 && /\D/.test(text[caret - 1])) caret--;
  }
  return caret;
}
