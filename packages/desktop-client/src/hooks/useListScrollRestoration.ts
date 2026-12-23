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
    let restoredScrollHeight = 0;
    let isRestored = false;

    const restore = () => {
      const target = getTargetScrollTop(position, layout, list.clientHeight);
      list.scrollTop = target;
      // The browser caps this when the content isn't tall enough yet
      restoredScrollTop = list.scrollTop;
      restoredScrollHeight = list.scrollHeight;
      isRestored = Math.abs(restoredScrollTop - target) <= 1;
    };

    // Rows are measured, and older pages loaded, after the list first renders.
    // Stay lined up while that changes its height, until the user scrolls.
    const observer = new ResizeObserver(restore);

    // Row heights can also change without changing the total height, which only
    // shows in the position of the rows. Leave the list alone if it was
    // scrolled, `onScroll` decides what that means.
    const rowObserver = new MutationObserver(() => {
      if (isRestored && Math.abs(list.scrollTop - restoredScrollTop) <= 1) {
        restore();
      }
    });

    const cleanup = () => {
      observer.disconnect();
      rowObserver.disconnect();
      list.removeEventListener('scroll', onScroll);
      USER_INPUT_EVENTS.forEach(event => list.removeEventListener(event, stop));
    };
    const stop = () => {
      savedPosition.current = undefined;
      cleanup();
    };
    // Catches scrolling without input events, e.g. by a screen reader. Until
    // the position is reached the virtualizer can move the list as well, but
    // only when the height of its content changes.
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = list;
      const isSameHeight = scrollHeight === restoredScrollHeight;
      const isAtEnd = scrollTop >= scrollHeight - clientHeight - 1;
      // Content that got shorter also moves the list up, to its new end
      const isCapped = isAtEnd && scrollTop < restoredScrollTop;
      if (
        (isRestored || isSameHeight) &&
        !isCapped &&
        Math.abs(scrollTop - restoredScrollTop) > 1
      ) {
        stop();
      }
    };

    observer.observe(list);
    Array.from(list.children).forEach(child => observer.observe(child));
    rowObserver.observe(list, {
      attributes: true,
      attributeFilter: ['style'],
      subtree: true,
    });
    list.addEventListener('scroll', onScroll, { passive: true });
    USER_INPUT_EVENTS.forEach(event =>
      list.addEventListener(event, stop, { passive: true }),
    );

    return cleanup;
  }, [isReady, layout, listRef]);
}

/**
 * Where to scroll to so that the saved rows are back where they were.
 */
function getTargetScrollTop<T>(
  { scrollTop, rows }: ScrollPosition,
  layout: ListLayout<T>,
  clientHeight: number,
): number {
  const targets = rows.flatMap(({ key, offset }) => {
    const info = layout.getLayoutInfo(key);
    return info ? [info.rect.y - offset] : [];
  });
  if (targets.length === 0) {
    return scrollTop;
  }
  // A row moves elsewhere in the list when its date is edited. Skip rows that
  // ended up far from where most of the others are.
  const sorted = [...targets].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return (
    targets.find(target => Math.abs(target - median) <= clientHeight / 2) ??
    median
  );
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
