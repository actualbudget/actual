import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useLayoutHotkeys } from '#hooks/useLayoutHotkeys';

function press(key: string, code: string) {
  fireEvent.keyDown(document, { key, code });
  fireEvent.keyUp(document, { key, code });
}

describe('useLayoutHotkeys', () => {
  it('fires once on a QWERTY keyboard', () => {
    const callback = vi.fn();
    renderHook(() => useLayoutHotkeys('f', callback));

    press('f', 'KeyF');

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('follows the character that a Dvorak keyboard types', () => {
    const callback = vi.fn();
    renderHook(() => useLayoutHotkeys('f', callback));

    // On Dvorak, F sits where QWERTY has Y, and U sits on the QWERTY F
    press('u', 'KeyF');
    expect(callback).not.toHaveBeenCalled();

    press('f', 'KeyY');
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('goes by key position when the layout has no Latin letters', () => {
    const callback = vi.fn();
    renderHook(() => useLayoutHotkeys('f', callback));

    press('\u0430', 'KeyF');

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('does not go by key position for an accented Latin letter', () => {
    const callback = vi.fn();
    renderHook(() => useLayoutHotkeys('t', callback));

    // On the French Bépo layout, è sits on the QWERTY T
    press('\u00e8', 'KeyT');

    expect(callback).not.toHaveBeenCalled();
  });

  it.each([
    ['f', 'KeyF'],
    ['\u0430', 'KeyF'],
  ])('runs the latest callback for %s without dependencies', (key, code) => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = renderHook(
      ({ callback }) => useLayoutHotkeys('f', callback),
      { initialProps: { callback: first } },
    );
    rerender({ callback: latest });

    press(key, code);

    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });
});
