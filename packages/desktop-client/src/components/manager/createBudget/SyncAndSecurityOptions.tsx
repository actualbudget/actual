import { Trans, useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type { UserEntity } from '@actual-app/core/types/models';

import { Link } from '#components/common/Link';
import { Checkbox } from '#components/forms';
import { useMultiuserEnabled, useServerURL } from '#components/ServerContext';
import { SettingsRow } from '#components/settings/SettingsRow';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';

import { CollapsibleSection } from './CollapsibleSection';
import { EncryptionOption } from './EncryptionOption';
import { UserAccessOption } from './UserAccessOption';

export type BudgetServerOptions = {
  isSyncEnabled: boolean;
  isEncryptionEnabled: boolean;
  encryptionPassword: string;
  userIdsWithAccess: string[];
};

/**
 * The users picked that the page has in its list, and so can show: a budget
 * is shared with nobody out of sight.
 */
export function getUserIdsToShareWith(
  options: BudgetServerOptions,
  serverUsers: UserEntity[] | null,
) {
  return options.userIdsWithAccess.filter(userId =>
    serverUsers?.some(user => user.id === userId),
  );
}

type SyncAndSecurityOptionsProps = {
  options: BudgetServerOptions;
  onOptionsChange: (options: BudgetServerOptions) => void;
  // The users of the server, once they have been asked for. Held by the
  // page, for the list to outlast this section being folded away
  serverUsers: UserEntity[] | null;
  onServerUsersLoaded: (serverUsers: UserEntity[]) => void;
  passwordError: string | null;
  // Set once an encrypted budget was refused because the server is out of
  // reach
  encryptionServerError: string | null;
  // Held by the page, which opens the section when it asks for the password
  isExpanded: boolean;
  onIsExpandedChange: (isExpanded: boolean) => void;
};

/**
 * What the sync server does with the new budget: hold a copy, hold it
 * encrypted, open it to other users. Folded away until asked for, with a line
 * that says what will happen as it stands.
 */
export function SyncAndSecurityOptions({
  options,
  onOptionsChange,
  serverUsers,
  onServerUsersLoaded,
  passwordError,
  encryptionServerError,
  isExpanded,
  onIsExpandedChange,
}: SyncAndSecurityOptionsProps) {
  const { t } = useTranslation();
  const serverURL = useServerURL();
  const serverStatus = useSyncServerStatus();
  const isMultiuserEnabled = useMultiuserEnabled();

  const headingStyle = { ...styles.mediumText, fontWeight: 600 };
  const noteStyle = {
    ...styles.smallText,
    lineHeight: 1.5,
    color: theme.settingsCardTextSubdued,
  };

  if (serverStatus === 'no-server' || !serverURL) {
    return (
      <View
        style={{
          flexShrink: 0,
          gap: spacing.xxs,
          padding: `${spacing.md}px ${spacing.lg}px`,
        }}
      >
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

  const isOnline = serverStatus === 'online';
  // Encryption that was asked for still stands when the server drops away,
  // so it stays on the page then, for its password to be given or for it to
  // be taken back
  const isEncryptionShown =
    options.isSyncEnabled && (isOnline || options.isEncryptionEnabled);
  // The same goes for the users who were picked: the budget is shared with
  // them if it reaches the server after all, so they stay on the page too
  const pickedUserIds =
    options.isSyncEnabled && isMultiuserEnabled
      ? getUserIdsToShareWith(options, serverUsers)
      : [];
  const isUserAccessShown =
    options.isSyncEnabled &&
    isMultiuserEnabled &&
    (isOnline || pickedUserIds.length > 0);

  const summary = !options.isSyncEnabled
    ? t('Kept on this device only')
    : [
        // Not by its address, which can be any length: the bar at the foot
        // of the page gives that
        isOnline ? t('Syncs to your server') : t('The server is offline'),
        options.isEncryptionEnabled ? t('Encrypted') : null,
        pickedUserIds.length > 0 ? t('Shared') : null,
      ]
        .filter(part => part != null)
        .join(' · ');

  return (
    <CollapsibleSection
      title={t('Sync and security')}
      summary={summary}
      isExpanded={isExpanded}
      onIsExpandedChange={onIsExpandedChange}
    >
      <SettingsRow
        htmlFor="new-budget-sync"
        title={t('Sync to the server')}
        description={t(
          'Keeps a copy of the budget on your server, so that it is on your other devices too. Turn this off to keep the budget on this device only.',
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
        {options.isSyncEnabled && !isOnline && !options.isEncryptionEnabled && (
          <Text style={{ ...noteStyle, color: theme.warningText }}>
            <Trans>
              The server cannot be reached right now. The budget will be created
              on this device, and you will be asked to upload it once the server
              is back.
            </Trans>
          </Text>
        )}
      </SettingsRow>
      {isEncryptionShown && (
        <EncryptionOption
          isEnabled={options.isEncryptionEnabled}
          password={options.encryptionPassword}
          passwordError={passwordError}
          serverError={encryptionServerError}
          isServerOffline={!isOnline}
          onIsEnabledChange={isEncryptionEnabled =>
            onOptionsChange({ ...options, isEncryptionEnabled })
          }
          onPasswordChange={encryptionPassword =>
            onOptionsChange({ ...options, encryptionPassword })
          }
        />
      )}
      {isUserAccessShown && (
        <UserAccessOption
          users={serverUsers}
          onUsersLoaded={onServerUsersLoaded}
          userIdsWithAccess={options.userIdsWithAccess}
          onUserIdsWithAccessChange={userIdsWithAccess =>
            onOptionsChange({ ...options, userIdsWithAccess })
          }
        />
      )}
    </CollapsibleSection>
  );
}
