import { renderHook } from '@testing-library/react';

import { useDebouncedCallback } from './useDebouncedCallback';

describe('useDebouncedCallback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('calls the latest callback once, with the last arguments', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { result, rerender } = renderHook(
      ({ callback }) => useDebouncedCallback(callback, 100),
      { initialProps: { callback: first } },
    );

    result.current('a');
    result.current('b');
    rerender({ callback: latest });
    vi.advanceTimersByTime(100);

    expect(first).not.toHaveBeenCalled();
    expect(latest.mock.calls).toEqual([['b']]);
  });

  it('drops a pending call when unmounted', () => {
    const callback = vi.fn();
    const { result, unmount } = renderHook(() =>
      useDebouncedCallback(callback, 100),
    );

    result.current();
    unmount();
    vi.advanceTimersByTime(100);

    expect(callback).not.toHaveBeenCalled();
  });
});
