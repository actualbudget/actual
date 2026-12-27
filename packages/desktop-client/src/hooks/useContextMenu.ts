import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';

import type { Falsy } from '@actual-app/core/types/util';

import {
  addItems,
  closeContextMenu,
  setContextMenuPosition,
} from '#contextmenu/contextMenuSlice';
import type { ContextMenuItem } from '#contextmenu/types';
import { useRefEventListener } from '#hooks/useRefEventListener';
import { useDispatch } from '#redux';

type UseContextMenuProps = {
  triggerRef: RefObject<HTMLElement | null>;
  enabled?: boolean;
  items: Falsy<ContextMenuItem>[];
  /** Closes the menu opened from this trigger when the value changes. */
  closeOnChange?: string;
};

export function useContextMenu({
  triggerRef,
  enabled = true,
  items,
  closeOnChange,
}: UseContextMenuProps) {
  const dispatch = useDispatch();
  const openedItemsRef = useRef<ContextMenuItem[]>([]);

  const processedItems = items.filter(
    item => item && (typeof item === 'symbol' || !item.hidden),
  ) as ContextMenuItem[];

  useRefEventListener(triggerRef, 'contextmenu', (e: MouseEvent) => {
    if (enabled) {
      e.preventDefault();
      openedItemsRef.current = processedItems;
      dispatch(addItems(processedItems));
      dispatch(setContextMenuPosition({ x: e.clientX, y: e.clientY }));
    }
  });

  useEffect(() => {
    if (!closeOnChange) {
      return;
    }
    return () => {
      dispatch((dispatch, getState) => {
        // All triggers share one menu, so leave it alone if another opened it.
        // Separators are the same symbol in every menu and can't tell them apart
        const { items } = getState().contextMenu;
        const isOwnMenu = openedItemsRef.current.some(
          item => typeof item === 'object' && items.includes(item),
        );
        if (isOwnMenu) {
          dispatch(closeContextMenu());
        }
      });
    };
  }, [closeOnChange, dispatch]);

  const handleContextMenu = useCallback(() => {
    if (!triggerRef.current || !enabled) return;
    const rect = triggerRef.current.getBoundingClientRect();
    // prefer MouseEvent bubbling over dispatching events to
    // allow nesting context menu actions
    triggerRef.current.dispatchEvent(
      new MouseEvent('contextmenu', {
        clientX: rect.x,
        clientY: rect.y + rect.height,
        bubbles: true,
      }),
    );
  }, [triggerRef, enabled]);

  return { handleContextMenu };
}
