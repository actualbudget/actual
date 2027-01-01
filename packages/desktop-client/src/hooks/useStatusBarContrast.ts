import { useEffect } from 'react';
import type { RefObject } from 'react';

import * as Platform from '@actual-app/core/shared/platform';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';

import { useThemeKey } from './useMetaThemeColor';

/**
 * In the iOS app, keeps the clock readable while the element is behind it:
 * dark on a light background, and light on a dark one.
 */
export function useStatusBarContrast(ref: RefObject<HTMLElement | null>) {
  const themeKey = useThemeKey();

  useEffect(() => {
    if (!Platform.isNativeMobileApp || !Platform.isIOS || !ref.current) {
      return;
    }

    const { backgroundColor } = window.getComputedStyle(ref.current);
    void SystemBars.setStyle({
      style: isDark(backgroundColor)
        ? SystemBarsStyle.Dark
        : SystemBarsStyle.Light,
    });
  }, [ref, themeKey]);

  useEffect(() => {
    if (!Platform.isNativeMobileApp || !Platform.isIOS) {
      return;
    }

    return () => {
      // What the app starts with.
      void SystemBars.setStyle({ style: SystemBarsStyle.Default });
    };
  }, []);
}

function isDark(color: string) {
  // Themes may use any CSS color, so let the browser convert it.
  const context = document.createElement('canvas').getContext('2d');
  if (!context) {
    return false;
  }
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  return red * 0.299 + green * 0.587 + blue * 0.114 < 128;
}
