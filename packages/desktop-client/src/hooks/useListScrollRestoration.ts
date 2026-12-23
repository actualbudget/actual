import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { ListLayout } from 'react-aria-components';
import { useLocation } from 'react-router';

type ScrollPosition = {
  scrollTop: number;
  // The rows that were on screen, with their distance from the top of the list
  rows: Array<{ key: string | number; offset: number }>;
};

// Keyed by history entry. Going back returns to the same entry, while opening
// the page again creates a new one, which starts at the top.
const scrollPositions = new Map<string, ScrollPosition>();

const USER_INPUT_EVENTS = ['pointerdown', 'wheel', 'keydown'] as const;

type UseListScrollRestorationProps<T> = {
  /** The list element, which is what scrolls. */
  listRef: RefObject<HTMLElement | null>;
  /** The layout instance given to the list's `Virtualizer`. */
  layout: ListLayout<T>;
  /** Whether the list has any items yet. Nothing is restored until then. */
  isReady: boolean;
};

/**
 * Returns a virtualized list to where it was when the user left the page, once
 * they navigate back to it.
 *
 * The height of a row is an estimate until it is rendered, so the same scroll
 * offset can show different rows. The list is lined up with the rows that were
 * on screen instead, which also works when some of them are gone.
 */
export function useListScrollRestoration<T>({
  listRef,
  layout,
  isReady,
}: UseListScrollRestorationProps<T>) {
  const { key: locationKey } = useLocation();
  const savedPosition = useRef(scrollPositions.get(locationKey));

  useLayoutEffect(() => {
    if (!isReady) {
      return;
    }
    const list = listRef.current;
    return () => {
      if (list) {
        scrollPositions.set(locationKey, getScrollPosition(list, layout));
      }
    };
  }, [isReady, layout, listRef, locationKey]);

  useLayoutEffect(() => {
    const list = listRef.current;
    const position = savedPosition.current;
    if (!isReady || !list || !position || position.scrollTop === 0) {
      return;
    }

    let restoredScrollTop = 0;
    let isRestored = false;

    const restore = () => {
      const row = position.rows.find(({ key }) => layout.getLayoutInfo(key));
      const rowTop = row && layout.getLayoutInfo(row.key)?.rect.y;
      const target =
        row && rowTop !== undefined ? rowTop - row.offset : position.scrollTop;
      list.scrollTop = target;
      // The browser caps this when the content isn't tall enough yet
      restoredScrollTop = list.scrollTop;
      isRestored = Math.abs(restoredScrollTop - target) <= 1;
    };

    // Rows are measured, and older pages loaded, after the list first renders.
    // Stay lined up while that changes its height, until the user scrolls.
    const observer = new ResizeObserver(restore);

    const cleanup = () => {
      observer.disconnect();
      list.removeEventListener('scroll', onScroll);
      USER_INPUT_EVENTS.forEach(event => list.removeEventListener(event, stop));
    };
    const stop = () => {
      savedPosition.current = undefined;
      cleanup();
    };
    // Catches scrolling without input events, e.g. by a screen reader. The
    // virtualizer also moves the list while it is still growing, so this only
    // counts once the position was reached.
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = list;
      const isAtEnd = scrollTop >= scrollHeight - clientHeight - 1;
      // Content that got shorter also moves the list up, to its new end
      const isCapped = isAtEnd && scrollTop < restoredScrollTop;
      if (
        isRestored &&
        !isCapped &&
        Math.abs(scrollTop - restoredScrollTop) > 1
      ) {
        stop();
      }
    };

    observer.observe(list);
    Array.from(list.children).forEach(child => observer.observe(child));
    list.addEventListener('scroll', onScroll, { passive: true });
    USER_INPUT_EVENTS.forEach(event =>
      list.addEventListener(event, stop, { passive: true }),
    );

    return cleanup;
  }, [isReady, layout, listRef]);
}

function getScrollPosition<T>(
  list: HTMLElement,
  layout: ListLayout<T>,
): ScrollPosition {
  const { scrollTop } = list;
  const visibleRect = layout.virtualizer?.visibleRect;
  const rows = visibleRect
    ? layout
        .getVisibleLayoutInfos(visibleRect)
        .filter(({ type, rect }) => type === 'item' && rect.maxY > scrollTop)
        .map(({ key, rect }) => ({ key, offset: rect.y - scrollTop }))
    : [];
  return { scrollTop, rows };
}
