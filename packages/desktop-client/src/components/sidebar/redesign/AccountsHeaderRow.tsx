import { Trans, useTranslation } from 'react-i18next';

import {
  SvgAdd,
  SvgCheveronDownUp,
  SvgCheveronUpDown,
} from '@actual-app/components/icons/v1';
import { SvgSearchAlternate } from '@actual-app/components/icons/v2';
import { theme } from '@actual-app/components/theme';
import { radius, spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

import { Link } from '#components/common/Link';
import { getAccountsInScope } from '#components/currency/totalScopes';
import { useAccounts } from '#hooks/useAccounts';
import { replaceModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';
import * as bindings from '#spreadsheet/bindings';

import { SidebarBalance } from './SidebarBalance';
import { SidebarIconButton } from './SidebarIconButton';

type AccountsHeaderRowProps = {
  allOpen: boolean;
  onToggleAll: () => void;
  isToggleAllDisabled: boolean;
  isSearchOpen: boolean;
  onToggleSearch: () => void;
};

export function AccountsHeaderRow({
  allOpen,
  onToggleAll,
  isToggleAllDisabled,
  isSearchOpen,
  onToggleSearch,
}: AccountsHeaderRowProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { data: accounts = [] } = useAccounts();

  const onAddAccount = () => {
    dispatch(replaceModal({ modal: { name: 'add-account', options: {} } }));
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingBlock: spacing.xs,
        paddingInline: spacing.sm,
      }}
    >
      <Link
        variant="internal"
        to="/accounts"
        isExactPathMatch
        style={{
          fontSize: 13,
          fontWeight: 700,
          textDecoration: 'none',
          color: theme.sidebarItemText,
          paddingBlock: spacing.xxs,
          paddingInline: spacing.xs,
          marginInline: -spacing.xs,
          borderRadius: radius.sm,
          '&:hover, &:focus-visible': {
            backgroundColor: theme.sidebarItemBackgroundHover,
          },
        }}
        activeStyle={{ color: theme.sidebarItemTextSelected }}
      >
        <Trans>Accounts</Trans>
      </Link>
      <SidebarIconButton
        Icon={allOpen ? SvgCheveronDownUp : SvgCheveronUpDown}
        label={allOpen ? t('Collapse all groups') : t('Expand all groups')}
        isDisabled={isToggleAllDisabled}
        onPress={onToggleAll}
      />
      <SidebarIconButton
        Icon={SvgSearchAlternate}
        label={t('Find account')}
        isToggledOn={isSearchOpen}
        onPress={onToggleSearch}
      />
      <SidebarIconButton
        Icon={SvgAdd}
        label={t('Add account')}
        onPress={onAddAccount}
      />
      <View style={{ flex: 1 }} />
      <Link
        variant="internal"
        to="/accounts"
        isExactPathMatch
        style={{ textDecoration: 'none', color: theme.sidebarItemText }}
        activeStyle={{ color: theme.sidebarItemTextSelected }}
      >
        <SidebarBalance
          binding={bindings.allAccountBalance()}
          totalAccounts={getAccountsInScope(accounts, 'all')}
          testId="sidebar-all-accounts-balance"
          style={{ fontSize: 12, fontWeight: 600 }}
        />
      </Link>
    </View>
  );
}
