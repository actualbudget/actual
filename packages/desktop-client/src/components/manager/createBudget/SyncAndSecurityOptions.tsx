import React, { useId } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import {
  SvgCheveronDown,
  SvgCheveronRight,
} from '@actual-app/components/icons/v1';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

import { Link } from '#components/common/Link';
import { Checkbox } from '#components/forms';
import { useMultiuserEnabled, useServerURL } from '#components/ServerContext';
import { SettingsCard } from '#components/settings/SettingsCard';
import { SettingsRow } from '#components/settings/SettingsRow';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';

import { EncryptionOption } from './EncryptionOption';
import { UserAccessOption } from './UserAccessOption';

export type BudgetServerOptions = {
  isSyncEnabled: boolean;
  isEncryptionEnabled: boolean;
  encryptionPassword: string;
  userIdsWithAccess: string[];
};

type SyncAndSecurityOptionsProps = {
  options: BudgetServerOptions;
  onOptionsChange: (options: BudgetServerOptions) => void;
  passwordError: string | null;
  // Held by the page, which opens the section when it asks for the password
  isExpanded: boolean;
  onIsExpandedChange: (isExpanded: boolean) => void;
};

function getServerName(serverURL: string) {
  try {
    return new URL(serverURL).host;
  } catch {
    return serverURL;
  }
}

/**
 * What the sync server does with the new budget: hold a copy, hold it
 * encrypted, open it to other users. Folded away until asked for, with a line
 * that says what will happen as it stands.
 */
export function SyncAndSecurityOptions({
  options,
  onOptionsChange,
  passwordError,
  isExpanded,
  onIsExpandedChange,
}: SyncAndSecurityOptionsProps) {
  const { t } = useTranslation();
  const serverURL = useServerURL();
  const serverStatus = useSyncServerStatus();
  const isMultiuserEnabled = useMultiuserEnabled();
  const panelId = useId();

  const headingStyle = { ...styles.mediumText, fontWeight: 600 };
  const noteStyle = {
    ...styles.smallText,
    lineHeight: 1.5,
    color: theme.settingsCardTextSubdued,
  };

  if (serverStatus === 'no-server' || !serverURL) {
    return (
      <View style={{ flexShrink: 0, gap: spacing.xxs }}>
        <h2 style={{ ...headingStyle, margin: 0 }}>
          <Trans>Sync and security</Trans>
        </h2>
        <Text style={noteStyle}>
          <Trans>
            No sync server is connected, so this budget stays on this device.
          </Trans>{' '}
          <Link variant="internal" to="/config-server">
            <Trans>Connect to a server</Trans>
          </Link>
        </Text>
      </View>
    );
  }

  const serverName = getServerName(serverURL);
  const isOnline = serverStatus === 'online';
  const hasServerCopy = isOnline && options.isSyncEnabled;
  // Encryption that was asked for still stands when the server drops away,
  // so it stays on the page then, for its password to be given or for it to
  // be taken back
  const isEncryptionShown =
    options.isSyncEnabled && (isOnline || options.isEncryptionEnabled);
  const sharedUserCount =
    hasServerCopy && isMultiuserEnabled ? options.userIdsWithAccess.length : 0;

  const summary = !options.isSyncEnabled
    ? t('Kept on this device only')
    : !isOnline
      ? t('The server is offline')
      : [
          t('Syncs to {{serverName}}', { serverName }),
          options.isEncryptionEnabled ? t('Encrypted') : null,
          sharedUserCount > 0 ? t('Shared') : null,
        ]
          .filter(part => part != null)
          .join(' · ');

  const Chevron = isExpanded ? SvgCheveronDown : SvgCheveronRight;

  return (
    <View style={{ flexShrink: 0, gap: spacing.sm }}>
      <h2 style={{ margin: 0, fontSize: 'inherit', fontWeight: 'inherit' }}>
        <Button
          variant="bare"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onPress={() => onIsExpandedChange(!isExpanded)}
          style={{
            width: '100%',
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'flex-start',
            gap: spacing.sm,
            padding: `${spacing.xs}px ${spacing.sm}px`,
            // The chevron sits in line with the cards' edge
            margin: `0 -${spacing.sm}px`,
            textAlign: 'left',
          }}
        >
          <Chevron
            style={{ flexShrink: 0, width: 16, height: 16, marginTop: 2 }}
          />
          <View style={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
            <Text style={headingStyle}>
              <Trans>Sync and security</Trans>
            </Text>
            <Text style={noteStyle}>{summary}</Text>
          </View>
        </Button>
      </h2>

      {isExpanded && (
        <SettingsCard id={panelId}>
          <SettingsRow
            htmlFor="new-budget-sync"
            title={t('Sync to the server')}
            description={t(
              'Keeps a copy of the budget on {{serverName}}, so that it is on your other devices too. Turn this off to keep the budget on this device only.',
              { serverName },
            )}
            control={
              <Checkbox
                id="new-budget-sync"
                checked={options.isSyncEnabled}
                onChange={event =>
                  onOptionsChange({
                    ...options,
                    isSyncEnabled: event.currentTarget.checked,
                  })
                }
                style={{ marginRight: 0 }}
              />
            }
          >
            {options.isSyncEnabled && !isOnline && (
              <Text style={{ ...noteStyle, color: theme.warningText }}>
                <Trans>
                  The server cannot be reached right now. The budget will be
                  created on this device, and you will be asked to upload it
                  once the server is back.
                </Trans>
              </Text>
            )}
          </SettingsRow>
          {isEncryptionShown && (
            <EncryptionOption
              isEnabled={options.isEncryptionEnabled}
              password={options.encryptionPassword}
              passwordError={passwordError}
              onIsEnabledChange={isEncryptionEnabled =>
                onOptionsChange({ ...options, isEncryptionEnabled })
              }
              onPasswordChange={encryptionPassword =>
                onOptionsChange({ ...options, encryptionPassword })
              }
            />
          )}
          {hasServerCopy && isMultiuserEnabled && (
            <UserAccessOption
              userIdsWithAccess={options.userIdsWithAccess}
              onUserIdsWithAccessChange={userIdsWithAccess =>
                onOptionsChange({ ...options, userIdsWithAccess })
              }
            />
          )}
        </SettingsCard>
      )}
    </View>
  );
}
