import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import {
  getStoredStorageBackend,
  setStoredStorageBackend,
} from '@actual-app/core/platform/client/browser-preload';
import type { StorageBackend } from '@actual-app/core/platform/client/browser-preload';
import { send } from '@actual-app/core/platform/client/connection';

import { Checkbox } from '#components/forms';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import {
  describePreviousStorageError,
  returnToPreviousStorage,
} from '#util/previous-storage';

import { FeatureControl } from './FeatureControl';
import { SettingsRow } from './SettingsRow';

/**
 * The way back from the sqlite-wasm storage for budget files, which is
 * the default, to the previous engine while that still exists. Switching
 * off moves every budget back first; switching on only stores the choice,
 * and budgets move over when they are next opened, so nothing is lost
 * either way. Both relaunch the app.
 */
export function StorageBackendToggle() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [activeBackend, setActiveBackend] = useState<StorageBackend | null>(
    null,
  );
  const [isSwitching, setIsSwitching] = useState(false);
  // The engine actually running decides, so the box agrees with the
  // description and one click puts the stored choice right when they differ
  const isEnabled = (activeBackend ?? getStoredStorageBackend()) !== 'legacy';

  useEffect(() => {
    let isCancelled = false;
    void send('storage-info')
      .then(info => {
        if (!isCancelled) {
          setActiveBackend(info.backend);
        }
      })
      .catch(() => {
        // No answer from the backend: the stored choice decides
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  async function toggle() {
    setIsSwitching(true);
    if (isEnabled) {
      const error = await returnToPreviousStorage();
      if (error) {
        dispatch(
          addNotification({
            notification: {
              type: 'error',
              message: describePreviousStorageError(error),
            },
          }),
        );
        setIsSwitching(false);
      }
      return;
    }
    setStoredStorageBackend('opfs');
    window.Actual.relaunch();
  }

  const backendDescription =
    activeBackend === 'opfs'
      ? t('private file system (OPFS)')
      : activeBackend === 'memory-idb'
        ? t('in memory, saved to IndexedDB')
        : activeBackend === 'legacy'
          ? t('absurd-sql, IndexedDB blocks (previous engine)')
          : null;

  return (
    <SettingsRow
      htmlFor="settings-storage-backend"
      title={<Trans>Browser storage engine</Trans>}
      description={
        <Text style={{ color: theme.warningText }}>
          {isEnabled ? (
            <Trans>
              Budgets are kept in the browser's private file system using
              SQLite's own WebAssembly build, or in memory and saved to
              IndexedDB where that is unavailable. Untick to move every budget
              in this browser back to the previous engine, which will be removed
              in a coming release. Export a backup first if a budget exists only
              on this device, close Actual in all other tabs, and expect the app
              to reload.
            </Trans>
          ) : (
            <Trans>
              This browser is using the previous engine, which will be removed
              in a coming release. Tick to keep budgets in the browser's private
              file system using SQLite's own WebAssembly build, or in memory and
              saved to IndexedDB where that is unavailable; each budget moves
              over when it is next opened. Close Actual in all other tabs first,
              and expect the app to reload.
            </Trans>
          )}{' '}
          {backendDescription && (
            <Trans>Currently active: {{ backendDescription }}.</Trans>
          )}
        </Text>
      }
      control={
        <FeatureControl feedbackLink="https://github.com/actualbudget/actual/issues/9668">
          <Checkbox
            id="settings-storage-backend"
            checked={isEnabled}
            disabled={isSwitching}
            onChange={() => void toggle()}
            style={{ marginRight: 0 }}
          />
        </FeatureControl>
      }
    />
  );
}
