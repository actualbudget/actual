import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSideInset } from './useSideInset';

function mockInsets({ left, right }: { left: number; right: number }) {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.dataset.sideInset === 'left' ? left : right;
    },
  );
}

describe('useSideInset', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('finds the side of the status area', () => {
    mockInsets({ left: 0, right: 84 });
    expect(renderHook(() => useSideInset()).result.current).toEqual({
      side: 'right',
      width: 84,
    });

    mockInsets({ left: 84, right: 0 });
    expect(renderHook(() => useSideInset()).result.current).toEqual({
      side: 'left',
      width: 84,
    });
  });

  it('ignores devices with no side inset, or with one on both sides', () => {
    mockInsets({ left: 0, right: 0 });
    expect(renderHook(() => useSideInset()).result.current).toBeNull();

    mockInsets({ left: 59, right: 59 });
    expect(renderHook(() => useSideInset()).result.current).toBeNull();
  });
});
