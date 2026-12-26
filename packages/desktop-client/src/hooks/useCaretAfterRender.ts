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

/** The caret position in the input's text that is nearest to a point */
export function caretAtPoint(input: HTMLInputElement, clientX: number) {
  const style = getComputedStyle(input);
  const text = document.createElement('span');
  text.textContent = input.value;
  Object.assign(text.style, {
    position: 'fixed',
    visibility: 'hidden',
    whiteSpace: 'pre',
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontStyle: style.fontStyle,
    fontWeight: style.fontWeight,
    fontVariantNumeric: style.fontVariantNumeric,
    fontFeatureSettings: style.fontFeatureSettings,
    letterSpacing: style.letterSpacing,
  });
  document.body.append(text);
  const range = document.createRange();
  const widthTo = (index: number) => {
    if (!text.firstChild || index === 0) return 0;
    range.setStart(text.firstChild, 0);
    range.setEnd(text.firstChild, index);
    return range.getBoundingClientRect().width;
  };

  const paddingLeft = parseFloat(style.paddingLeft);
  const contentWidth =
    input.clientWidth - paddingLeft - parseFloat(style.paddingRight);
  const spare = Math.max(contentWidth - widthTo(input.value.length), 0);
  const indent =
    style.textAlign === 'center'
      ? spare / 2
      : style.textAlign === 'right' || style.textAlign === 'end'
        ? spare
        : 0;
  const x =
    clientX -
    input.getBoundingClientRect().left -
    parseFloat(style.borderLeftWidth) -
    paddingLeft -
    indent +
    input.scrollLeft;

  let caret = 0;
  for (let index = 1; index <= input.value.length; index++) {
    if (Math.abs(widthTo(index) - x) < Math.abs(widthTo(caret) - x)) {
      caret = index;
    }
  }
  text.remove();
  return caret;
}
