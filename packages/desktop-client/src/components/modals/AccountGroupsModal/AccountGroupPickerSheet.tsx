import { useTranslation } from 'react-i18next';

import { SvgAdd } from '@actual-app/components/icons/v1';
import { theme } from '@actual-app/components/theme';
import type {
  AccountEntity,
  AccountGroupEntity,
} from '@actual-app/core/types/models';

import { useUpdateAccountMutation } from '#accounts';
import { MobileSheet } from '#components/mobile/MobileSheet';
import { MobileSheetSection } from '#components/mobile/MobileSheetSection';
import { useAccount } from '#hooks/useAccount';
import { useAccountGroups } from '#hooks/useAccountGroups';
import { pushModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

import { AccountGroupPickerRow } from './AccountGroupPickerRow';

type AccountGroupPickerSheetProps = {
  accountId: AccountEntity['id'];
};

export function AccountGroupPickerSheet({
  accountId,
}: AccountGroupPickerSheetProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const account = useAccount(accountId);
  const { data: groups = [] } = useAccountGroups();
  const updateAccount = useUpdateAccountMutation();

  const selectedGroupId =
    account != null &&
    groups.some(group => group.id === account.account_group_id)
      ? account.account_group_id
      : null;

  return (
    <MobileSheet name="account-groups" title={t('Account group')}>
      {({ close }) => {
        const onSelect = (groupId: AccountGroupEntity['id'] | null) => {
          updateAccount.mutate({
            account: { id: accountId, account_group_id: groupId },
          });
          close();
        };

        return (
          <MobileSheetSection>
            <AccountGroupPickerRow
              label={t('None')}
              isSelected={selectedGroupId == null}
              onPress={() => onSelect(null)}
            />
            {groups.map(group => (
              <AccountGroupPickerRow
                key={group.id}
                label={group.name}
                isSelected={selectedGroupId === group.id}
                onPress={() => onSelect(group.id)}
                menuLabel={t('{{group}} options', { group: group.name })}
                onOpenMenu={() =>
                  dispatch(
                    pushModal({
                      modal: {
                        name: 'account-group-menu',
                        options: { groupId: group.id },
                      },
                    }),
                  )
                }
              />
            ))}
            <AccountGroupPickerRow
              label={t('New group')}
              leading={
                <SvgAdd
                  width={13}
                  height={13}
                  style={{ flexShrink: 0, color: theme.pageTextLight }}
                />
              }
              onPress={() =>
                dispatch(
                  pushModal({
                    modal: {
                      name: 'new-account-group',
                      options: { accountId },
                    },
                  }),
                )
              }
            />
          </MobileSheetSection>
        );
      }}
    </MobileSheet>
  );
}
