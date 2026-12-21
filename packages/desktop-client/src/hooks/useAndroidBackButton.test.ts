import type * as Platform from '@actual-app/core/shared/platform';
import { App as CapacitorApp } from '@capacitor/app';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useAndroidBackButton } from './useAndroidBackButton';

const { platform, removeListener } = vi.hoisted(() => ({
  platform: { isNativeMobileApp: true, isAndroid: true },
  removeListener: vi.fn(),
}));

vi.mock('@actual-app/core/shared/platform', async importOriginal => ({
  ...(await importOriginal<typeof Platform>()),
  get isNativeMobileApp() {
    return platform.isNativeMobileApp;
  },
  get isAndroid() {
    return platform.isAndroid;
  },
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async () => ({ remove: removeListener })),
    minimizeApp: vi.fn(async () => undefined),
  },
}));

function pressBack(canGoBack: boolean) {
  const [, listener] = vi.mocked(CapacitorApp.addListener).mock
    .calls[0] as unknown as [string, (event: { canGoBack: boolean }) => void];
  listener({ canGoBack });
}

describe('useAndroidBackButton', () => {
  afterEach(() => {
    platform.isNativeMobileApp = true;
    platform.isAndroid = true;
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('goes back in history when there is a previous page', () => {
    const back = vi.spyOn(window.history, 'back').mockReturnValue(undefined);
    renderHook(() => useAndroidBackButton());

    expect(CapacitorApp.addListener).toHaveBeenCalledWith(
      'backButton',
      expect.any(Function),
    );
    pressBack(true);

    expect(back).toHaveBeenCalledTimes(1);
    expect(CapacitorApp.minimizeApp).not.toHaveBeenCalled();
  });

  it('minimizes the app at the first page', () => {
    const back = vi.spyOn(window.history, 'back').mockReturnValue(undefined);
    renderHook(() => useAndroidBackButton());

    pressBack(false);

    expect(CapacitorApp.minimizeApp).toHaveBeenCalledTimes(1);
    expect(back).not.toHaveBeenCalled();
  });

  it('removes the listener on unmount', async () => {
    const { unmount } = renderHook(() => useAndroidBackButton());

    unmount();
    await vi.waitFor(() => expect(removeListener).toHaveBeenCalledTimes(1));
  });

  it('does nothing outside the Android app', () => {
    platform.isAndroid = false;
    renderHook(() => useAndroidBackButton());

    expect(CapacitorApp.addListener).not.toHaveBeenCalled();
  });

  it('does nothing in a browser on Android', () => {
    platform.isNativeMobileApp = false;
    renderHook(() => useAndroidBackButton());

    expect(CapacitorApp.addListener).not.toHaveBeenCalled();
  });
});
