import { useEffect, useState } from 'react';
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
  // The other users of the server, who can be given access. Null until the
  // server has answered, and kept by the page from then on: this row is
  // taken down when its section folds
  users: UserEntity[] | null;
  onUsersLoaded: (users: UserEntity[]) => void;
  userIdsWithAccess: string[];
  onUserIdsWithAccessChange: (userIdsWithAccess: string[]) => void;
};

/** On a multi-user server, the other users who may open the new budget. */
export function UserAccessOption({
  users,
  onUsersLoaded,
  userIdsWithAccess,
  onUserIdsWithAccessChange,
}: UserAccessOptionProps) {
  const { t } = useTranslation();
  const currentUserId = useSelector(state => state.user.data?.userId);
  const [hasLoadFailed, setHasLoadFailed] = useState(false);

  // Asked for once. A list that is in is not asked for again when the row
  // comes back: the users picked from it stay on the page whatever the
  // server answers the next time
  const hasUsers = users != null;
  useEffect(() => {
    if (hasUsers) {
      return;
    }
    let isCancelled = false;

    async function loadUsers() {
      const result = await send('users-get').catch(() => null);
      if (isCancelled) {
        return;
      }
      if (Array.isArray(result)) {
        // Without the user who is signed in, whose budget it is. Told apart
        // here, while the server says who that is: once it drops away it
        // no longer does, and the list is still shown
        onUsersLoaded(
          result.filter(
            user =>
              user.enabled && user.userName !== '' && user.id !== currentUserId,
          ),
        );
      } else {
        setHasLoadFailed(true);
      }
    }

    void loadUsers();
    return () => {
      isCancelled = true;
    };
  }, [hasUsers, onUsersLoaded, currentUserId]);

  const otherUsers = users ?? [];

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
      {hasLoadFailed && !hasUsers && (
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
