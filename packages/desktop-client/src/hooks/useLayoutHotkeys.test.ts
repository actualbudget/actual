import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useLayoutHotkeys } from './useLayoutHotkeys';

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
});
