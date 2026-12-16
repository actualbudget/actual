import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { NativeLayoutProvider } from './NativeLayoutProvider';

const platform = vi.hoisted(() => ({ isNativeMobileApp: true }));
vi.mock('@actual-app/core/shared/platform', () => platform);

afterEach(() => {
  vi.unstubAllGlobals();
  platform.isNativeMobileApp = true;
});

it('keeps a wide native screen mobile in portrait and follows width in landscape', () => {
  const orientation = Object.assign(new EventTarget(), {
    type: 'portrait-primary',
  });
  vi.stubGlobal('screen', { orientation });
  vi.stubGlobal('innerWidth', 640);
  vi.stubGlobal('innerHeight', 300);
  const { result } = renderHook(useResponsive, {
    wrapper: NativeLayoutProvider,
  });

  expect(result.current).toMatchObject({
    isNarrowWidth: true,
    width: 640,
    height: 300,
  });
  act(() => {
    orientation.type = 'landscape-primary';
    orientation.dispatchEvent(new Event('change'));
  });
  expect(result.current.isNarrowWidth).toBe(false);
  act(() => {
    orientation.type = 'portrait-secondary';
    orientation.dispatchEvent(new Event('change'));
  });
  expect(result.current.isNarrowWidth).toBe(true);
});

it('uses width without subscribing to orientation changes in a browser', () => {
  platform.isNativeMobileApp = false;
  const orientation = { type: 'portrait-primary', addEventListener: vi.fn() };
  vi.stubGlobal('screen', { orientation });
  const { result } = renderHook(useResponsive, {
    wrapper: NativeLayoutProvider,
  });

  expect(result.current.isNarrowWidth).toBe(false);
  expect(orientation.addEventListener).not.toHaveBeenCalled();
});

it('uses width when screen orientation is unavailable', () => {
  vi.stubGlobal('screen', {});
  const { result } = renderHook(useResponsive, {
    wrapper: NativeLayoutProvider,
  });
  expect(result.current.isNarrowWidth).toBe(false);
});
