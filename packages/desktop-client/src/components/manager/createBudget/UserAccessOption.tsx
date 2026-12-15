import React, { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import type { UserEntity } from '@actual-app/core/types/models';

import { LabeledCheckbox } from '#components/forms/LabeledCheckbox';
import { SettingsRow } from '#components/settings/SettingsRow';
import { useSelector } from '#redux';

type UserAccessOptionProps = {
  userIdsWithAccess: string[];
  onUserIdsWithAccessChange: (userIdsWithAccess: string[]) => void;
};

/** On a multi-user server, the other users who may open the new budget. */
export function UserAccessOption({
  userIdsWithAccess,
  onUserIdsWithAccessChange,
}: UserAccessOptionProps) {
  const { t } = useTranslation();
  const currentUserId = useSelector(state => state.user.data?.userId);
  // Null until the server has answered
  const [users, setUsers] = useState<UserEntity[] | null>(null);
  const [hasLoadFailed, setHasLoadFailed] = useState(false);

  useEffect(() => {
    let isCancelled = false;

    async function loadUsers() {
      const result = await send('users-get').catch(() => null);
      if (isCancelled) {
        return;
      }
      if (Array.isArray(result)) {
        setUsers(result);
      } else {
        setHasLoadFailed(true);
      }
    }

    void loadUsers();
    return () => {
      isCancelled = true;
    };
  }, []);

  const otherUsers = (users ?? []).filter(
    user => user.enabled && user.userName !== '' && user.id !== currentUserId,
  );

  const noteStyle = {
    ...styles.smallText,
    lineHeight: 1.5,
    color: theme.settingsCardTextSubdued,
  };

  return (
    <SettingsRow
      title={t('Who can open this budget')}
      description={t(
        'You will be its owner. Access can be changed later from the user menu, under User access.',
      )}
    >
      {hasLoadFailed && (
        <Text style={{ ...noteStyle, color: theme.warningText }}>
          <Trans>
            The users of this server could not be loaded. You can share the
            budget once it is created.
          </Trans>
        </Text>
      )}
      {users != null && otherUsers.length === 0 && (
        <Text style={noteStyle}>
          <Trans>There are no other users on this server yet.</Trans>
        </Text>
      )}
      {otherUsers.length > 0 && (
        <View role="group" aria-label={t('Who can open this budget')}>
          {otherUsers.map(user => (
            <LabeledCheckbox
              key={user.id}
              id={`new-budget-access-${user.id}`}
              checked={userIdsWithAccess.includes(user.id)}
              onChange={event =>
                onUserIdsWithAccessChange(
                  event.currentTarget.checked
                    ? [...userIdsWithAccess, user.id]
                    : userIdsWithAccess.filter(userId => userId !== user.id),
                )
              }
              style={{ flex: '0 0 auto' }}
            >
              <Text style={styles.smallText}>
                {user.displayName
                  ? `${user.displayName} (${user.userName})`
                  : user.userName}
              </Text>
            </LabeledCheckbox>
          ))}
        </View>
      )}
    </SettingsRow>
  );
}
