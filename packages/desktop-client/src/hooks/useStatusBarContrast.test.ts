import { SystemBars } from '@capacitor/core';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useStatusBarContrast } from './useStatusBarContrast';

vi.mock('@actual-app/core/shared/platform', () => ({
  isNativeMobileApp: true,
  isIOS: true,
}));

vi.mock('@capacitor/core', () => ({
  SystemBars: { setStyle: vi.fn() },
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT', Default: 'DEFAULT' },
}));

vi.mock('./useMetaThemeColor', () => ({ useThemeKey: () => 'theme' }));

function renderWith(pixel: number[]) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillRect: vi.fn(),
    getImageData: () => ({ data: pixel }),
  } as never);
  return renderHook(() =>
    useStatusBarContrast({ current: document.createElement('div') }),
  );
}

describe('useStatusBarContrast', () => {
  beforeEach(() => {
    vi.mocked(SystemBars.setStyle).mockClear();
  });

  it.each([
    ['dark', 'light', [255, 255, 255, 255], 'LIGHT'],
    ['light', 'dark', [36, 39, 51, 255], 'DARK'],
  ])(
    'uses a %s clock on a %s background, and then resets it',
    (_clock, _background, pixel, style) => {
      const { unmount } = renderWith(pixel);
      expect(SystemBars.setStyle).toHaveBeenLastCalledWith({ style });

      unmount();
      expect(SystemBars.setStyle).toHaveBeenLastCalledWith({
        style: 'DEFAULT',
      });
    },
  );
});
