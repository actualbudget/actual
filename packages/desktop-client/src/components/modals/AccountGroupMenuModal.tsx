import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useDeleteAccountGroupMutation,
  useMoveAccountGroupMutation,
  useUpdateAccountGroupMutation,
} from '#account-groups';
import { MobileSheet } from '#components/mobile/MobileSheet';
import { MobileSheetConfirm } from '#components/mobile/MobileSheetConfirm';
import { MobileSheetRow } from '#components/mobile/MobileSheetRow';
import { MobileSheetSection } from '#components/mobile/MobileSheetSection';
import { buildAccountSide } from '#components/sidebar/redesign/useSidebarAccountTree';
import { useAccountGroups } from '#hooks/useAccountGroups';
import { useAccounts } from '#hooks/useAccounts';
import { collapseModals, replaceModal } from '#modals/modalsSlice';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

type AccountGroupMenuModalProps = Extract<
  ModalType,
  { name: 'account-group-menu' }
>['options'];

export function AccountGroupMenuModal({
  groupId,
  isOffBudget,
}: AccountGroupMenuModalProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { data: groups = [], isPlaceholderData } = useAccountGroups();
  const { data: accounts = [] } = useAccounts();
  const updateGroup = useUpdateAccountGroupMutation();
  const moveGroup = useMoveAccountGroupMutation();
  const deleteGroup = useDeleteAccountGroupMutation();
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const group = groups.find(item => item.id === groupId);
  const isGroupGone = !isPlaceholderData && group == null;
  useEffect(() => {
    if (isGroupGone) {
      dispatch(collapseModals({ rootModalName: 'account-group-menu' }));
    }
  }, [dispatch, isGroupGone]);

  if (!group) {
    return null;
  }

  const sideAccounts = accounts.filter(
    account => !account.closed && Boolean(account.offbudget) === isOffBudget,
  );
  const shownGroups =
    isOffBudget == null
      ? groups
      : buildAccountSide(sideAccounts, groups).buckets.flatMap(bucket =>
          bucket.group ? [bucket.group] : [],
        );
  const shownIndex = shownGroups.findIndex(item => item.id === group.id);
  const previousGroup = shownIndex > 0 ? shownGroups[shownIndex - 1] : null;
  const nextGroup =
    shownIndex >= 0 && shownIndex < shownGroups.length - 1
      ? shownGroups[shownIndex + 1]
      : null;

  const onRename = (newName: string) => {
    const isTaken = groups.some(
      item =>
        item.id !== group.id &&
        item.name.toLowerCase() === newName.toLowerCase(),
    );
    if (isTaken) {
      return t('A group with this name already exists.');
    }
    updateGroup.mutate({ id: group.id, name: newName });
    return undefined;
  };

  const onMoveDown = () => {
    if (nextGroup == null) {
      return;
    }
    const groupAfterNext =
      groups[groups.findIndex(item => item.id === nextGroup.id) + 1];
    moveGroup.mutate({ id: group.id, targetId: groupAfterNext?.id ?? null });
  };

  return (
    <MobileSheet
      name="account-group-menu"
      title={group.name}
      onTitleUpdate={onRename}
    >
      {({ close, editTitle, isEditingTitle }) =>
        isConfirmingDelete ? (
          <MobileSheetConfirm
            message={t('Delete {{name}}?', { name: group.name })}
            detail={t('The accounts in it are kept and left ungrouped.')}
            confirmLabel={t('Delete')}
            isDestructive
            onCancel={() => setIsConfirmingDelete(false)}
            onConfirm={() => {
              close();
              deleteGroup.mutate({ id: group.id });
            }}
          />
        ) : (
          <MobileSheetSection>
            {!isEditingTitle && (
              <MobileSheetRow label={t('Rename')} onPress={editTitle} />
            )}
            <MobileSheetRow
              label={t('Add account')}
              onPress={() =>
                dispatch(
                  replaceModal({
                    modal: {
                      name: 'add-account',
                      options: {
                        accountGroupId: group.id,
                        offBudget: isOffBudget,
                      },
                    },
                  }),
                )
              }
            />
            {previousGroup != null && (
              <MobileSheetRow
                label={t('Move up')}
                onPress={() =>
                  moveGroup.mutate({
                    id: group.id,
                    targetId: previousGroup.id,
                  })
                }
              />
            )}
            {nextGroup != null && (
              <MobileSheetRow label={t('Move down')} onPress={onMoveDown} />
            )}
            <MobileSheetRow
              label={t('Delete')}
              isDestructive
              onPress={() => setIsConfirmingDelete(true)}
            />
          </MobileSheetSection>
        )
      }
    </MobileSheet>
  );
}
