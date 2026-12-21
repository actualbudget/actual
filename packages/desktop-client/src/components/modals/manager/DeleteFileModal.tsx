import React, { useLayoutEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button, ButtonWithLoading } from '@actual-app/components/button';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';

import { deleteBudget } from '#budgetfiles/budgetfilesSlice';
import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch, useSelector } from '#redux';

type DeleteFileModalProps = Extract<
  ModalType,
  { name: 'delete-budget' }
>['options'];

export function DeleteFileModal({ file }: DeleteFileModalProps) {
  const { t } = useTranslation();

  // If the state is "broken" that means it was created by another
  // user. The current user should be able to delete the local file,
  // but not the remote one
  const isCloudFile = 'cloudFileId' in file && file.state !== 'broken';
  const serverStatus = useSyncServerStatus();
  const dispatch = useDispatch();

  // Get current user info to check ownership
  const userData = useSelector(state => state.user.data);
  const currentUserId = userData?.userId;

  // Check if current user is the owner or has admin permissions
  const isOwner = 'owner' in file && file.owner === currentUserId;
  const isAdmin = userData?.permission === 'ADMIN';
  const canDeleteFromServer = isOwner || isAdmin;

  const [loadingState, setLoadingState] = useState<'cloud' | 'local' | null>(
    null,
  );
  // Set once a delete found the copy on this device in storage the browser
  // keeps Actual out of, with what the browser said about it, if anything
  const [unreachable, setUnreachable] = useState<{
    browserError: string | null;
  } | null>(null);
  const browserError = unreachable?.browserError;
  const unreachableMessageRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const message = unreachableMessageRef.current;
    // If the delete button had focus when it disappeared, focus falls to the body.
    if (
      unreachable &&
      message &&
      message.ownerDocument.activeElement === message.ownerDocument.body
    ) {
      message.focus();
    }
  }, [unreachable]);

  async function onDelete(
    scope: 'cloud' | 'local',
    payload: Parameters<typeof deleteBudget>[0],
    close: () => void,
  ) {
    setLoadingState(scope);
    // A request that fails outright is reported by the store
    const result = await dispatch(deleteBudget(payload))
      .unwrap()
      .catch(() => null);
    setLoadingState(null);

    if (result === 'opfs-unavailable') {
      // Nothing was deleted: say why, and what can be done about it
      const info = await send('storage-info').catch(() => null);
      setUnreachable({ browserError: info?.opfsError ?? null });
      return;
    }
    if (result === 'fail') {
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t('Failed to delete {{fileName}}.', {
              fileName: file.name,
            }),
          },
        }),
      );
    }
    close();
  }

  return (
    <Modal name="delete-budget">
      {({ state }) => (
        <>
          <ModalHeader
            title={t('Delete {{fileName}}', { fileName: file.name })}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          <View
            style={{
              padding: 15,
              gap: 15,
              paddingTop: 0,
              paddingBottom: 25,
              maxWidth: 512,
              lineHeight: '1.5em',
            }}
          >
            {unreachable && (
              <>
                <Text ref={unreachableMessageRef} tabIndex={-1}>
                  <Trans>
                    This browser is not letting Actual use its private file
                    system, where the copy of this file on this device is kept.
                    Nothing was deleted. Restarting the browser may bring it
                    back.
                  </Trans>
                </Text>
                {file.state === 'synced' ? (
                  <>
                    <Text>
                      <Trans>
                        If it does not, you can remove this copy and download
                        the file again from your server. Changes that were never
                        synced will be lost.
                      </Trans>
                    </Text>
                    <ButtonWithLoading
                      isLoading={loadingState === 'local'}
                      style={{
                        alignSelf: 'center',
                        padding: '10px 30px',
                        fontSize: 14,
                        color: theme.errorText,
                        borderColor: theme.errorText,
                      }}
                      onPress={() =>
                        onDelete(
                          'local',
                          { id: file.id, shouldAbandonUnreachable: true },
                          () => state.close(),
                        )
                      }
                    >
                      <Trans>Remove from this device</Trans>
                    </ButtonWithLoading>
                  </>
                ) : (
                  <Text>
                    <Trans>
                      Actual cannot confirm that this file is on a server, so
                      this copy has been left as it is.
                    </Trans>
                  </Text>
                )}
                {browserError && (
                  <Text style={{ color: theme.pageTextSubdued }}>
                    <Trans>The browser reported: {{ browserError }}</Trans>
                  </Text>
                )}
              </>
            )}

            {!unreachable &&
              isCloudFile &&
              (canDeleteFromServer ? (
                <>
                  <Text>
                    <Trans>
                      This is a <strong>hosted file</strong> which means it is
                      stored on your server to make it available for download on
                      any device. You can delete it from the server, which will
                      also remove it from all of your devices.
                    </Trans>
                  </Text>

                  {serverStatus === 'online' ? (
                    <ButtonWithLoading
                      variant="primary"
                      isLoading={loadingState === 'cloud'}
                      style={{
                        // oxlint-disable-next-line actual/theme-token-roles
                        backgroundColor: theme.errorText,
                        alignSelf: 'center',
                        border: 0,
                        padding: '10px 30px',
                        fontSize: 14,
                      }}
                      onPress={() =>
                        onDelete(
                          'cloud',
                          {
                            id: 'id' in file ? file.id : undefined,
                            cloudFileId: file.cloudFileId,
                          },
                          () => state.close(),
                        )
                      }
                    >
                      <Trans>Delete file from all devices</Trans>
                    </ButtonWithLoading>
                  ) : (
                    <Button
                      isDisabled
                      style={{
                        alignSelf: 'center',
                        padding: '10px 30px',
                        fontSize: 14,
                      }}
                    >
                      <Trans>Server is not available</Trans>
                    </Button>
                  )}
                </>
              ) : (
                <Text>
                  <Trans>
                    This is a <strong>hosted file</strong> shared with you. Only
                    the file owner can delete it from the server.
                  </Trans>
                </Text>
              ))}

            {!unreachable && 'id' in file && (
              <>
                {isCloudFile ? (
                  <Text>
                    <Trans>
                      You can also delete just the local copy. This will remove
                      all local data and the file will be listed as available
                      for download.
                    </Trans>
                  </Text>
                ) : (
                  <Text>
                    {file.state === 'broken' ? (
                      <Trans>
                        This is a <strong>hosted file</strong> but it was
                        created by another user. You can only delete the local
                        copy.
                      </Trans>
                    ) : (
                      <Trans>
                        This a <strong>local file</strong> which is not stored
                        on a server.
                      </Trans>
                    )}{' '}
                    <Trans>
                      Deleting it will remove it and all of its backups
                      permanently.
                    </Trans>
                  </Text>
                )}

                <ButtonWithLoading
                  variant={isCloudFile ? 'normal' : 'primary'}
                  isLoading={loadingState === 'local'}
                  style={{
                    alignSelf: 'center',
                    marginTop: 10,
                    padding: '10px 30px',
                    fontSize: 14,
                    ...(isCloudFile
                      ? {
                          color: theme.errorText,
                          borderColor: theme.errorText,
                        }
                      : {
                          border: 0,
                          // oxlint-disable-next-line actual/theme-token-roles
                          backgroundColor: theme.errorText,
                        }),
                  }}
                  onPress={() =>
                    onDelete('local', { id: file.id }, () => state.close())
                  }
                >
                  <Trans>Delete file locally</Trans>
                </ButtonWithLoading>
              </>
            )}
          </View>
        </>
      )}
    </Modal>
  );
}
