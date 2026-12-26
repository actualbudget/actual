import { Trans } from 'react-i18next';

import { useDispatch, useSelector } from '#redux';
import { signOut } from '#users/usersSlice';

import type { TitlebarWarning } from './types';

export function usePasswordHashWarning(): TitlebarWarning | null {
  const dispatch = useDispatch();
  const needsUpgrade = useSelector(
    state => state.user.data?.passwordNeedsUpgrade ?? false,
  );

  if (!needsUpgrade) {
    return null;
  }

  return {
    id: 'password-hash',
    title: <Trans>Outdated password protection</Trans>,
    description: (
      <Trans>
        The server stores your password the way older versions of Actual did,
        which protects it less strongly. Sign out and sign in again to upgrade
        it: your password stays the same.
      </Trans>
    ),
    action: {
      label: <Trans>Sign out</Trans>,
      onPress: () => void dispatch(signOut()),
    },
  };
}
