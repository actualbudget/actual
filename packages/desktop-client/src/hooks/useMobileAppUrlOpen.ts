import { useEffect, useEffectEvent } from 'react';

import { send } from '@actual-app/core/platform/client/connection';
import * as Platform from '@actual-app/core/shared/platform';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { t } from 'i18next';

import { setAppState } from '#app/appSlice';
import { pushModal } from '#modals/modalsSlice';
import { addNotification } from '#notifications/notificationsSlice';
import { loadPrefs } from '#prefs/prefsSlice';
import { useStore } from '#redux';
import type { AppStore } from '#redux/store';

import { useNavigate } from './useNavigate';

type Navigate = ReturnType<typeof useNavigate>;

// The file types the apps offer to open; keep in step with
// CFBundleDocumentTypes in Info.plist and the intent filter in
// AndroidManifest.xml.
const TRANSACTION_FILE_EXTENSIONS = ['ofx', 'qfx', 'csv'];
const BUDGET_FILE_EXTENSION = 'zip';

const SHORTCUT_PATHS = ['/transactions/new', '/accounts', '/reports'];

const ANDROID_LAUNCH_URL_KEY = 'handled-launch-url';

/**
 * Handles the URLs the iOS and Android apps are opened with:
 *
 * - OpenID sign-in happens in the system browser and comes back through the
 *   app's `actualbudget://` URL scheme. That callback is routed to the in-app
 *   /openid-cb page, which writes the token and finishes the login.
 * - A file picked with "Open in Actual" (in Files, Mail, etc.) arrives as a
 *   `file://` (iOS) or `content://` (Android) URL and is imported.
 * - Home screen shortcuts use a fixed set of destinations in the open budget.
 *
 * Use one listener because Capacitor delivers a URL received during startup
 * to the first listener only.
 */
export function useMobileAppUrlOpen() {
  const navigate = useNavigate();
  const store = useStore();

  // An effect event, so that the listener is attached once and not again
  // every time `navigate` changes, which is on every page change.
  const onUrlOpen = useEffectEvent((url: string) => {
    if (url.startsWith('file:') || url.startsWith('content:')) {
      void importOpenedFile(url, store, navigate);
      return;
    }
    const original = new URL(url);
    const { protocol } = original;
    const { host, pathname, search } = parseAsHttps(url) ?? original;
    if (
      protocol === 'actualbudget:' &&
      host === 'shortcut' &&
      SHORTCUT_PATHS.includes(pathname)
    ) {
      void whenAppIsIdle(store).then(() => {
        if (store.getState().prefs.local?.id) {
          void navigate(pathname);
        }
      });
    } else if (pathname === '/openid-cb') {
      void navigate(pathname + search);
    }
  });

  useEffect(() => {
    if (!Platform.isNativeMobileApp) {
      return;
    }

    const listener = CapacitorApp.addListener('appUrlOpen', ({ url }) =>
      onUrlOpen(url),
    );

    // Android sends the event only to an app that is already running; the URL
    // a cold launch came with has to be asked for. It stays the same for as
    // long as the app runs, so it is remembered to not import the file again
    // when the page reloads (session storage does not outlive the app).
    if (Platform.isAndroid) {
      void CapacitorApp.getLaunchUrl().then(launch => {
        if (
          launch?.url &&
          sessionStorage.getItem(ANDROID_LAUNCH_URL_KEY) !== launch.url
        ) {
          sessionStorage.setItem(ANDROID_LAUNCH_URL_KEY, launch.url);
          onUrlOpen(launch.url);
        }
      });
    }

    return () => {
      void listener.then(handle => handle.remove());
    };
  }, []);
}

/**
 * The URL constructor in older versions of Chromium does not split a URL with
 * a custom scheme into separate host and path parts, but rather keeps both
 * under the path. This function injects a 'https:' prefix when parsing to work
 * around this bug. A URL without a host (`actualbudget:/openid-cb`,
 * `actualbudget:///openid-cb`) is left as it is, because as an https URL its
 * path would be read as the host. Returns null for a host that https does not
 * allow.
 */
export function parseAsHttps(url: string) {
  try {
    return new URL(url.replace(/^[^:]+:(?=\/\/[^/])/, 'https:'));
  } catch {
    return null;
  }
}

async function importOpenedFile(
  url: string,
  store: AppStore,
  navigate: Navigate,
) {
  const { dispatch } = store;

  function notify(type: 'warning' | 'error', message: string) {
    dispatch(addNotification({ notification: { type, message } }));
  }

  // A file that launched the app arrives while it is still starting.
  await whenAppIsIdle(store);

  let filename: string;
  try {
    // Loaded on demand to keep the plugin out of what web users download.
    const { Filesystem } = await import('@capacitor/filesystem');
    try {
      // An Android content:// URL does not end in the file's name. The name
      // is made unique so that a second file with the same name cannot
      // replace this one while its import is still open.
      const { name } = await Filesystem.stat({ path: url });
      filename = `${Date.now()}-${name.replaceAll(/[/\\]/g, '-')}`;
      const response = await fetch(Capacitor.convertFileSrc(url));
      if (!response.ok) {
        throw new Error(`Reading the file failed with ${response.status}`);
      }
      await send('upload-file-web', {
        filename,
        contents: await response.arrayBuffer(),
      });
    } finally {
      // iOS hands over a copy made for the app, which nothing else removes.
      if (url.startsWith('file:')) {
        void Filesystem.deleteFile({ path: url }).catch(error =>
          console.error('Failed to remove the opened file', error),
        );
      }
    }
  } catch (error) {
    console.error('Failed to read the opened file', error);
    notify('error', t('The file could not be read.'));
    return;
  }

  // Reading takes a moment, in which a budget may have started loading.
  await whenAppIsIdle(store);

  const filepath = `/uploads/${filename}`;
  const extension = filename.split('.').pop()?.toLowerCase() ?? '';
  const hasOpenBudget = !!store.getState().prefs.local?.id;

  if (extension === BUDGET_FILE_EXTENSION) {
    // ponytail: no import over an open budget. Closing a budget reloads the
    // native apps, which would drop the file; carry it across the reload if
    // people ask for this.
    if (hasOpenBudget) {
      notify(
        'warning',
        t(
          'Close the current budget first, then open the file again to import it.',
        ),
      );
      return;
    }
    dispatch(setAppState({ loadingText: t('Importing budget...') }));
    try {
      // Not the importBudget action: when that fails, the store shows the
      // error's code as a notification of its own.
      const { error } = await send('import-budget', {
        filepath,
        type: 'actual',
      });
      if (error) {
        console.error('Failed to import the opened file', error);
        notify(
          'error',
          t(
            'The file could not be imported. Only budgets exported from Actual can be opened.',
          ),
        );
      } else {
        await dispatch(loadPrefs());
        void navigate('/budget');
      }
    } finally {
      dispatch(setAppState({ loadingText: null }));
    }
    return;
  }

  if (!TRANSACTION_FILE_EXTENSIONS.includes(extension)) {
    notify('warning', t('This type of file cannot be opened in Actual.'));
    return;
  }

  if (!hasOpenBudget) {
    notify(
      'warning',
      t(
        'Open a budget first, then open the file again to import its transactions.',
      ),
    );
    return;
  }

  // The import is opened once the account picker has both a selection and
  // has closed, which come in either order: closing the picker also closes
  // whatever was opened on top of it.
  let accountId: string | undefined;
  let isPickerClosed = false;
  function importIntoSelectedAccount() {
    const selectedAccountId = accountId;
    if (!selectedAccountId || !isPickerClosed) {
      return;
    }
    dispatch(
      pushModal({
        modal: {
          name: 'import-transactions',
          options: {
            accountId: selectedAccountId,
            filename: filepath,
            onImported: () => void navigate(`/accounts/${selectedAccountId}`),
          },
        },
      }),
    );
  }
  dispatch(
    pushModal({
      modal: {
        name: 'account-autocomplete',
        options: {
          onSelect: id => {
            accountId = id;
            importIntoSelectedAccount();
          },
          onClose: () => {
            isPickerClosed = true;
            importIntoSelectedAccount();
          },
        },
      },
    }),
  );
}

// Idle: nothing is loading, and either a budget or the budget list is shown.
function whenAppIsIdle(store: AppStore) {
  function isIdle() {
    const { app, prefs } = store.getState();
    return (
      app.loadingText === null &&
      (!!prefs.local?.id || app.managerHasInitialized)
    );
  }

  return new Promise<void>(resolve => {
    if (isIdle()) {
      resolve();
      return;
    }
    const unsubscribe = store.subscribe(() => {
      if (isIdle()) {
        unsubscribe();
        resolve();
      }
    });
  });
}
