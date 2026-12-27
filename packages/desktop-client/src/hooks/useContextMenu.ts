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
  /** Gives the menu opened from this trigger its final items once loaded. */
  isLoading?: boolean;
};

// All triggers share one menu, so check which one opened it. Separators are the
// same symbol in every menu and can't tell them apart.
function isMenuShowing(
  menuItems: ContextMenuItem[],
  openedItems: ContextMenuItem[],
) {
  return openedItems.some(
    item => typeof item === 'object' && menuItems.includes(item),
  );
}

export function useContextMenu({
  triggerRef,
  enabled = true,
  items,
  closeOnChange,
  isLoading = false,
}: UseContextMenuProps) {
  const dispatch = useDispatch();
  const openedItemsRef = useRef<ContextMenuItem[]>([]);

  const processedItems = items.filter(
    item => item && (typeof item === 'symbol' || !item.hidden),
  ) as ContextMenuItem[];

  const latestItemsRef = useRef(processedItems);
  latestItemsRef.current = processedItems;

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
        if (
          isMenuShowing(getState().contextMenu.items, openedItemsRef.current)
        ) {
          dispatch(closeContextMenu());
        }
      });
    };
  }, [closeOnChange, dispatch]);

  useEffect(() => {
    if (isLoading || openedItemsRef.current.length === 0) {
      return;
    }
    dispatch((dispatch, getState) => {
      if (isMenuShowing(getState().contextMenu.items, openedItemsRef.current)) {
        openedItemsRef.current = latestItemsRef.current;
        dispatch(closeContextMenu());
        dispatch(addItems(latestItemsRef.current));
      }
    });
  }, [isLoading, dispatch]);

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
