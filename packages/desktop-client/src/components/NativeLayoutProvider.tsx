import React, { useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import { ForceNarrowLayoutContext } from '@actual-app/components/hooks/useResponsive';
import { isNativeMobileApp } from '@actual-app/core/shared/platform';

export function NativeLayoutProvider({ children }: { children: ReactNode }) {
  const isPortrait = useSyncExternalStore(subscribe, getIsPortrait);

  return (
    <ForceNarrowLayoutContext value={isNativeMobileApp && isPortrait}>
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
