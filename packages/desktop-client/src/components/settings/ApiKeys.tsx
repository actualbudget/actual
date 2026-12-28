import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { sendCatch } from '@actual-app/core/platform/client/connection';
import type { ApiKey } from '@actual-app/core/server/auth/api-keys';

import { useAdjustStateOnChange } from '#hooks/useAdjustStateOnChange';
import { useTriggeredEffect } from '#hooks/useTriggeredEffect';
import { pushModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

import { ServerVersionError } from './ServerVersionError';
import { SettingsRow } from './SettingsRow';

export function ApiKeys({ fileId }: { fileId: string }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [reload, setReload] = useState(0);
  const [failed, setFailed] = useState(false);

  useAdjustStateOnChange(() => setFailed(false), [fileId, reload]);

  useTriggeredEffect(() => {
    let active = true;
    void sendCatch('api-keys-list').then(result => {
      if (!active) return;
      if (result.error) setFailed(true);
      else setKeys(result.data.filter(key => key.fileIds.includes(fileId)));
    });
    return () => {
      active = false;
    };
  }, [fileId, reload]);

  function openModal(apiKey?: ApiKey) {
    dispatch(
      pushModal({
        modal: {
          name: 'api-key',
          options: {
            fileId,
            apiKey,
            onChange: () => setReload(value => value + 1),
          },
        },
      }),
    );
  }

  const addButton = (
    <Button isDisabled={!keys || failed} onPress={() => openModal()}>
      <Trans>Add key</Trans>
    </Button>
  );

  return (
    <SettingsRow
      title={t('API keys')}
      description={t('Generate credentials for use in the API/CLI.')}
      control={addButton}
    >
      {failed ? (
        <View style={{ gap: spacing.sm }}>
          <Text role="alert" style={{ color: theme.errorText }}>
            <ServerVersionError minimumVersion="26.12.0">
              <Trans>Failed to load API keys. Please try again.</Trans>
            </ServerVersionError>
          </Text>
          <Button onPress={() => setReload(value => value + 1)}>
            <Trans>Retry</Trans>
          </Button>
        </View>
      ) : (
        keys && (
          <View style={{ gap: spacing.xs }}>
            {keys.length === 0 && (
              <Text>
                <Trans>No API keys found for this budget.</Trans>
              </Text>
            )}
            {keys.map(key => (
              <View
                key={key.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: `1px solid ${theme.tableBorder}`,
                  backgroundColor: theme.tableBackground,
                }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: spacing.xs }}>
                  <Text
                    style={{ overflowWrap: 'anywhere', color: theme.tableText }}
                  >
                    {key.name}
                  </Text>
                  {key.permissions?.includes('bank-sync-global') && (
                    <Text style={{ color: theme.pageTextLight }}>
                      <Trans>Shared bank sync allowed</Trans>
                    </Text>
                  )}
                </View>
                <Button
                  aria-label={t('Revoke {{name}}', { name: key.name })}
                  onPress={() => openModal(key)}
                >
                  <Trans>Revoke</Trans>
                </Button>
              </View>
            ))}
          </View>
        )
      )}
    </SettingsRow>
  );
}
