import { useEffect, useState } from 'react';
import { Trans } from 'react-i18next';

import { listen, sendCatch } from '@actual-app/core/platform/client/connection';

import { useCurrentAccess } from '#hooks/useCurrentAccess';
import { useMetadataPref } from '#hooks/useMetadataPref';
import { useNavigate } from '#hooks/useNavigate';

import type { TitlebarWarning } from './types';

// Individual changes stay quick however long the history gets, but the file
// grows by about 350 bytes (60 zipped) per message, which slows down
// everything that handles the whole file: uploads, downloads and backups.
// Near 800,000 messages the upload passes the server's default 50 MB limit.
// Warn at half of that.
const MESSAGE_COUNT_THRESHOLD = 400_000;

export function useSyncHistoryWarning(): TitlebarWarning | null {
  const navigate = useNavigate();
  const [groupId] = useMetadataPref('groupId');
  // The server only lets the file owner or an admin reset sync (everyone,
  // when the server is not multi-user)
  const { isAdmin, isFileOwner } = useCurrentAccess();
  // The group id the history was last found to be large for, so that a count
  // from before a reset is never shown for the file after it
  const [largeGroupId, setLargeGroupId] = useState<string | null>(null);

  useEffect(() => {
    let latestRequest = 0;

    // The backend only gives a count for a file whose last sync with the
    // server went through. Without a reachable server the reset fails, and a
    // file whose sync was already reset on another device (its next sync
    // fails) has to be downloaded again, not uploaded over it.
    function check() {
      const request = ++latestRequest;
      // A failed count only means not warning: `sendCatch` keeps it from
      // raising the app-wide error notification
      void sendCatch('sync-message-count').then(({ data: count }) => {
        // Only the answer to the latest question counts
        if (request === latestRequest) {
          setLargeGroupId(
            typeof count === 'number' && count > MESSAGE_COUNT_THRESHOLD
              ? (groupId ?? null)
              : null,
          );
        }
      });
    }

    check();
    const unlisten = listen('sync-event', event => {
      if (
        event.type === 'success' ||
        event.type === 'error' ||
        event.type === 'unauthorized'
      ) {
        check();
      }
    });

    return () => {
      latestRequest++;
      unlisten();
    };
  }, [groupId]);

  if (!groupId || largeGroupId !== groupId || !(isAdmin || isFileOwner)) {
    return null;
  }

  return {
    id: 'sync-history',
    title: <Trans>Large sync history</Trans>,
    description: (
      <Trans>
        This budget has built up a lot of sync history, which makes the file
        large and can slow Actual down. Resetting sync clears it. Sync all your
        devices first: each of them will have to download the file again, and
        changes they have not synced yet will be lost.
      </Trans>
    ),
    action: {
      label: <Trans>Go to reset sync</Trans>,
      onPress: () => void navigate('/settings/advanced'),
    },
  };
}
