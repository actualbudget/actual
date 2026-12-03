import { useEffect, useState } from 'react';
import { Trans } from 'react-i18next';

import type { StorageBackend } from '@actual-app/core/platform/client/browser-preload';
import { send } from '@actual-app/core/platform/client/connection';
import { isElectron } from '@actual-app/core/shared/environment';
import * as Platform from '@actual-app/core/shared/platform';

import type { TitlebarWarning } from './types';

const STORAGE_DOCS_URL =
  'https://actualbudget.org/docs/troubleshooting/browser-storage';
const SHARED_ARRAY_BUFFER_DOCS_URL =
  'https://actualbudget.org/docs/troubleshooting/shared-array-buffer';

// Budgets not on the fast path: the sqlite-wasm engine fell back to memory
// plus IndexedDB, or the previous engine runs without SharedArrayBuffer.
export function useStorageWarning(): TitlebarWarning | null {
  const [backend, setBackend] = useState<StorageBackend | null>(null);
  // The native mobile apps run in one web view, so these warnings are noise
  const isIgnored = isElectron() || Platform.isNativeMobileApp;

  useEffect(() => {
    if (isIgnored) {
      return;
    }
    let isCancelled = false;
    void send('storage-info').then(info => {
      if (!isCancelled) {
        setBackend(info.backend);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [isIgnored]);

  if (isIgnored) {
    return null;
  }

  if (backend === 'memory-idb') {
    return {
      id: 'storage-fallback',
      title: <Trans>Faster storage is not available</Trans>,
      description: (
        <Trans>
          This browser cannot use Actual's faster storage, so budgets are kept
          in memory and saved about once a second. Keep a budget open in one tab
          at a time.
        </Trans>
      ),
      action: {
        label: <Trans>Learn more</Trans>,
        href: STORAGE_DOCS_URL,
      },
    };
  }

  if (backend === 'legacy' && typeof SharedArrayBuffer === 'undefined') {
    return {
      id: 'shared-array-buffer',
      title: <Trans>SharedArrayBuffer is not supported</Trans>,
      description: (
        <Trans>
          Your environment does not support SharedArrayBuffer. You may
          experience data loss or degraded functionality.
        </Trans>
      ),
      action: {
        label: <Trans>Learn more</Trans>,
        href: SHARED_ARRAY_BUFFER_DOCS_URL,
      },
    };
  }

  return null;
}
