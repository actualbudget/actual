import { act } from 'react';

import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCurrentMonth } from './useCurrentMonth';

function setVisibilityState(value: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    value,
    configurable: true,
    writable: true,
  });
}

describe('useCurrentMonth', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    global.currentMonth = '2026-06';
    setVisibilityState('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    global.currentMonth = null;
  });

  it('returns the current month', () => {
    const { result } = renderHook(() => useCurrentMonth());

    expect(result.current).toBe('2026-06');
  });

  it('picks up a new month while the page stays open', () => {
    const { result } = renderHook(() => useCurrentMonth());

    global.currentMonth = '2026-07';
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(result.current).toBe('2026-07');
  });

  it('picks up a new month when the page becomes visible again', () => {
    const { result } = renderHook(() => useCurrentMonth());

    global.currentMonth = '2026-07';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current).toBe('2026-07');
  });

  it('keeps the same month when nothing changed', () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useCurrentMonth();
    });
    const rendersBefore = renders;

    act(() => {
      vi.advanceTimersByTime(5 * 60_000);
    });

    expect(result.current).toBe('2026-06');
    expect(renders).toBe(rendersBefore);
  });

  it('stops checking after unmount', () => {
    const { unmount } = renderHook(() => useCurrentMonth());
    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
