import { Trans } from 'react-i18next';

import { isElectron } from '@actual-app/core/shared/environment';
import * as Platform from '@actual-app/core/shared/platform';

import type { TitlebarWarning } from './types';

export function useSharedArrayBufferWarning(): TitlebarWarning | null {
  const hasSharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';

  // Only show warning if SharedArrayBuffer is required and not supported.
  // The native mobile apps always run in the fallback mode (see
  // browser-preload/start.ts), so the warning is noise there.
  if (isElectron() || Platform.isNativeMobileApp || hasSharedArrayBuffer) {
    return null;
  }

  return {
    id: 'shared-array-buffer',
    title: <Trans>SharedArrayBuffer is not supported</Trans>,
    description: (
      <Trans>
        Your environment does not support SharedArrayBuffer. You may experience
        data loss or degraded functionality.
      </Trans>
    ),
    action: {
      label: <Trans>Learn more</Trans>,
      href: 'https://actualbudget.org/docs/troubleshooting/shared-array-buffer',
    },
  };
}
