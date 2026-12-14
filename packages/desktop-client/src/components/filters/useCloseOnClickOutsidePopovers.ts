import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

/**
 * Closes a filter popover when the user clicks outside every popover.
 *
 * A select opened inside the filter popover is its own popover. React Aria
 * only closes the topmost popover on an outside click, so without this the
 * first outside click closes just the select and a second click is needed
 * to close the filter. Clicks inside any popover, an autocomplete list, a
 * datepicker, a dialog or the trigger itself are left alone so the nested
 * controls keep their normal behaviour.
 */
export function useCloseOnClickOutsidePopovers(
  isOpen: boolean,
  onClose: () => void,
  triggerRef: RefObject<HTMLElement | null>,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handler = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      if (triggerRef.current?.contains(target)) {
        return;
      }
      if (
        target.closest('[data-popover]') ||
        target.closest('[data-testid$="-autocomplete-modal"]') ||
        target.closest('.pika-single') ||
        target.closest('[role="dialog"]')
      ) {
        return;
      }
      onCloseRef.current();
    };

    document.addEventListener('pointerdown', handler, true);
    return () => document.removeEventListener('pointerdown', handler, true);
  }, [isOpen, triggerRef]);
}
