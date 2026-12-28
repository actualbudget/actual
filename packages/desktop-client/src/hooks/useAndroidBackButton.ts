import { useEffect } from 'react';

import * as Platform from '@actual-app/core/shared/platform';
import { App as CapacitorApp } from '@capacitor/app';

export function useAndroidBackButton() {
  useEffect(() => {
    if (!Platform.isNativeMobileApp || !Platform.isAndroid) {
      return;
    }

    const listener = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        void CapacitorApp.minimizeApp();
      }
    });

    return () => {
      void listener.then(handle => handle.remove());
    };
  }, []);
}
