import React, { useLayoutEffect, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import { ForceNarrowLayoutContext } from '@actual-app/components/hooks/useResponsive';
import { forceNarrowLayoutAttribute } from '@actual-app/components/tokens';
import { isNativeMobileApp } from '@actual-app/core/shared/platform';

export function NativeLayoutProvider({ children }: { children: ReactNode }) {
  const isPortrait = useSyncExternalStore(subscribe, getIsPortrait);

  const forceNarrowLayout = isNativeMobileApp && isPortrait;

  useLayoutEffect(() => {
    if (!forceNarrowLayout) return;

    // Include modals and other portals rendered outside the app root.
    const root = document.documentElement;
    root.setAttribute(forceNarrowLayoutAttribute, '');
    return () => root.removeAttribute(forceNarrowLayoutAttribute);
  }, [forceNarrowLayout]);

  return (
    <ForceNarrowLayoutContext value={forceNarrowLayout}>
      {children}
    </ForceNarrowLayoutContext>
  );
}

function subscribe(onChange: () => void) {
  if (!isNativeMobileApp) {
    return () => undefined;
  }

  const { orientation } = window.screen;
  orientation?.addEventListener('change', onChange);
  return () => orientation?.removeEventListener('change', onChange);
}

// The keyboard can make a portrait viewport wider than it is tall.
// With no screen orientation API, keep the usual width-based layout.
function getIsPortrait() {
  return window.screen.orientation?.type.startsWith('portrait') ?? false;
}
