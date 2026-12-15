import React, { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { ButtonWithLoading } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { send } from '@actual-app/core/platform/client/connection';

import { loadAllFiles } from '#budgetfiles/budgetfilesSlice';
import { useServerURL } from '#components/ServerContext';
import { useMetadataPref } from '#hooks/useMetadataPref';
import { loadPrefs } from '#prefs/prefsSlice';
import { useDispatch } from '#redux';
import { getUploadError } from '#util/error';

import { SettingsRow } from './SettingsRow';

/**
 * The way back for a budget that was created to stay on this device: uploads
 * it to the server and starts syncing it. Shows for no other budget.
 */
export function SyncSettings() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const serverURL = useServerURL();
  const [isLocalOnly] = useMetadataPref('isLocalOnly');
  const [cloudFileId] = useMetadataPref('cloudFileId');
  const [isUploading, setIsUploading] = useState(false);
  const isStartingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  if (!serverURL || !isLocalOnly || cloudFileId) {
    return null;
  }

  async function onStartSyncing() {
    // A second press while the first is under way would upload the budget
    // a second time
    if (isStartingRef.current) {
      return;
    }
    isStartingRef.current = true;
    setIsUploading(true);
    setError(null);
    try {
      const { error: uploadError } = await send('start-syncing-budget');
      if (uploadError) {
        setError(getUploadError(uploadError));
        return;
      }

      await Promise.all([dispatch(loadPrefs()), dispatch(loadAllFiles())]);
    } finally {
      isStartingRef.current = false;
      setIsUploading(false);
    }
  }

  return (
    <SettingsRow
      title={t('Sync')}
      description={t(
        'This budget is kept on this device only. Start syncing to keep a copy on the server and have it on your other devices.',
      )}
      control={
        <ButtonWithLoading
          isLoading={isUploading}
          isDisabled={isUploading}
          onPress={onStartSyncing}
        >
          <Trans>Start syncing</Trans>
        </ButtonWithLoading>
      }
    >
      {error && <Text style={{ color: theme.errorText }}>{error}</Text>}
    </SettingsRow>
  );
}
