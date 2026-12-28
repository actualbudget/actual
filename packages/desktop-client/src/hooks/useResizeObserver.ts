import { useCallback, useRef } from 'react';

import { useLatestRef } from './useLatestRef';

type UseResizeObserverOptions = {
  // Measure synchronously on attach so the first paint uses the real size
  measureOnAttach?: boolean;
};

function getContentRect(el: Element): DOMRectReadOnly {
  const { width, height } = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const left =
    parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
  const top = parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth);
  const right =
    parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth);
  const bottom =
    parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
  return new DOMRectReadOnly(
    left,
    top,
    width - left - right,
    height - top - bottom,
  );
}

export function useResizeObserver<T extends Element>(
  func: (contentRect: DOMRectReadOnly) => void,
  { measureOnAttach = false }: UseResizeObserverOptions = {},
): (el: T | null) => void {
  const onResizeRef = useLatestRef(func);
  const observer = useRef<ResizeObserver | undefined>(undefined);

  const elementRef = useCallback(
    (el: T | null) => {
      observer.current ??= new ResizeObserver(entries => {
        onResizeRef.current(entries[0].contentRect);
      });
      observer.current.disconnect();
      if (el) {
        if (measureOnAttach) {
          onResizeRef.current(getContentRect(el));
        }
        observer.current.observe(el, { box: 'border-box' });
      }
    },
    [onResizeRef, measureOnAttach],
  );

  return elementRef;
}
