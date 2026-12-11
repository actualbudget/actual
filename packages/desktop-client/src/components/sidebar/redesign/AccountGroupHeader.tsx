import { useContext, useState } from 'react';
import {
  Button,
  TreeItem,
  TreeItemContent,
  TreeStateContext,
} from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { InitialFocus } from '@actual-app/components/initial-focus';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { radius, spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type {
  AccountEntity,
  AccountGroupEntity,
} from '@actual-app/core/types/models';
import { css } from '@emotion/css';

import {
  useDeleteAccountGroupMutation,
  useUpdateAccountGroupMutation,
} from '#account-groups';
import { useAccounts } from '#hooks/useAccounts';
import { useContextMenu } from '#hooks/useContextMenu';
import { pushModal, replaceModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';
import * as bindings from '#spreadsheet/bindings';

import { AccountRow } from './AccountRow';
import { CollapseChevron } from './CollapseChevron';
import { CountPill } from './CountPill';
import { DragHandle } from './DragHandle';
import { SidebarBalance } from './SidebarBalance';
import { dropZoneStyle, focusRingStyle, groupLabelStyle } from './styles';
import { SyncErrorRollup } from './SyncErrorRollup';
import { useTreeItemEditing } from './treeItemEditing';
import { treeKeys } from './treeKeys';

type AccountGroupHeaderProps = {
  group: AccountGroupEntity;
  side: 'on' | 'off';
  accounts: AccountEntity[];
  failedCount: number;
  isDropZoneActive: boolean;
};

export function AccountGroupHeader({
  group,
  side,
  accounts,
  failedCount,
  isDropZoneActive,
}: AccountGroupHeaderProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [isEditing, setIsEditing] = useTreeItemEditing(
    treeKeys.group(group.id),
  );
  const updateGroup = useUpdateAccountGroupMutation();
  const deleteGroup = useDeleteAccountGroupMutation();
  // The tree may be filtered by a search; the total covers the whole group
  const { data: allAccounts = [] } = useAccounts();

  const [rowElement, setRowElement] = useState<HTMLDivElement | null>(null);
  useContextMenu({
    triggerRef: { current: rowElement },
    items: [
      {
        name: 'account-group-add-account',
        text: t('Add account'),
        onClick: () =>
          dispatch(
            replaceModal({
              modal: {
                name: 'add-account',
                options: {
                  accountGroupId: group.id,
                  offBudget: side === 'off',
                },
              },
            }),
          ),
      },
      {
        name: 'account-group-rename',
        text: t('Rename group'),
        onClick: () => setIsEditing(true),
      },
      {
        name: 'account-group-delete',
        text: t('Delete group'),
        onClick: () =>
          dispatch(
            pushModal({
              modal: {
                name: 'confirm-delete',
                options: {
                  message: t(
                    'Are you sure you want to delete the group "{{name}}"? Any accounts in it will be kept but left ungrouped.',
                    { name: group.name },
                  ),
                  onConfirm: () => deleteGroup.mutate({ id: group.id }),
                },
              },
            }),
          ),
      },
    ],
  });

  const treeState = useContext(TreeStateContext);
  const key = treeKeys.group(group.id);

  return (
    <TreeItem
      ref={setRowElement}
      id={key}
      textValue={group.name}
      onAction={() => treeState?.toggleKey(key)}
      className={css({
        outline: 'none',
        borderRadius: radius.sm,
        marginBottom: spacing.xxs,
        ...(isDropZoneActive && dropZoneStyle),
        '&[data-dragging]': { opacity: 0.5 },
      })}
    >
      <TreeItemContent>
        {({ isExpanded, isHovered, isFocusVisible }) => (
          <View
            className={css({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              paddingBlock: spacing.xs,
              paddingLeft: spacing.xs + spacing.sm,
              paddingRight: spacing.sm,
              borderRadius: radius.sm,
              cursor: 'pointer',
              ...((isHovered || isFocusVisible) && {
                backgroundColor: theme.sidebarItemBackgroundHover,
              }),
              ...(isFocusVisible && focusRingStyle),
            })}
          >
            <Button
              slot="chevron"
              aria-label={
                isExpanded
                  ? t('Collapse {{group}}', { group: group.name })
                  : t('Expand {{group}}', { group: group.name })
              }
              className={css({
                display: 'flex',
                alignItems: 'center',
                padding: spacing.xxs,
                border: 'none',
                background: 'none',
                color: 'inherit',
                cursor: 'pointer',
                outline: 'none',
                borderRadius: radius.sm,
                '&[data-focus-visible]': focusRingStyle,
              })}
            >
              <CollapseChevron isOpen={isExpanded} />
            </Button>
            {isEditing ? (
              <InitialFocus>
                <Input
                  aria-label={t('Group name')}
                  style={{ flex: 1, padding: 0, fontSize: 12 }}
                  defaultValue={group.name}
                  onKeyDown={e => e.stopPropagation()}
                  onEnter={newGroupName => {
                    if (newGroupName.trim() !== '') {
                      updateGroup.mutate({ id: group.id, name: newGroupName });
                    }
                    setIsEditing(false);
                  }}
                  onEscape={() => setIsEditing(false)}
                  onBlur={() => setIsEditing(false)}
                />
              </InitialFocus>
            ) : (
              <>
                <Text style={{ ...groupLabelStyle, ...styles.ellipsisText }}>
                  {group.name}
                </Text>
                {!isExpanded && <CountPill count={accounts.length} />}
                <SyncErrorRollup count={failedCount} />
                <View style={{ flex: 1 }} />
                <SidebarBalance
                  binding={bindings.accountGroupBalance(
                    group.id,
                    side === 'off',
                  )}
                  totalAccounts={allAccounts.filter(
                    account =>
                      account.account_group_id === group.id &&
                      !!account.offbudget === (side === 'off') &&
                      !account.closed,
                  )}
                  style={{
                    fontSize: 11,
                    fontWeight: groupLabelStyle.fontWeight,
                    color: groupLabelStyle.color,
                  }}
                />
              </>
            )}
            <DragHandle />
          </View>
        )}
      </TreeItemContent>
      {accounts.map(account => (
        <AccountRow key={treeKeys.account(account.id)} account={account} />
      ))}
    </TreeItem>
  );
}
