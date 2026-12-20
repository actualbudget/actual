import { useId, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import {
  SvgAdd,
  SvgCheveronDownUp,
  SvgCheveronUpDown,
} from '@actual-app/components/icons/v1';
import { SvgSearchAlternate } from '@actual-app/components/icons/v2';
import { Menu } from '@actual-app/components/menu';
import { Popover } from '@actual-app/components/popover';
import { theme } from '@actual-app/components/theme';
import { radius, spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

import { EstimateDescription } from '#components/accounts/EstimateDescription';
import { Link } from '#components/common/Link';
import { useCurrentEstimateLines } from '#hooks/useCurrentEstimateLines';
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
  const estimateLines = useCurrentEstimateLines({});
  const estimateId = useId();
  const dispatch = useDispatch();
  const addButtonRef = useRef<HTMLDivElement>(null);
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);

  const onAddMenuSelect = (item: string) => {
    setIsAddMenuOpen(false);
    if (item === 'add-account') {
      dispatch(replaceModal({ modal: { name: 'add-account', options: {} } }));
    } else if (item === 'add-account-group') {
      dispatch(replaceModal({ modal: { name: 'new-account-group' } }));
    }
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
        aria-describedby={estimateLines.length ? estimateId : undefined}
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
      <View innerRef={addButtonRef} data-testid="sidebar-add-account">
        <SidebarIconButton
          Icon={SvgAdd}
          label={t('Add account or group')}
          isMenuOpen={isAddMenuOpen}
          onPress={() => setIsAddMenuOpen(true)}
        />
      </View>
      <Popover
        triggerRef={addButtonRef}
        placement="bottom start"
        isOpen={isAddMenuOpen}
        onOpenChange={() => setIsAddMenuOpen(false)}
      >
        <Menu
          onMenuSelect={onAddMenuSelect}
          items={[
            { name: 'add-account', text: t('Add account') },
            { name: 'add-account-group', text: t('Add account group') },
          ]}
        />
      </Popover>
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
          testId="sidebar-all-accounts-balance"
          title={estimateLines.join('\n')}
          style={{ fontSize: 12, fontWeight: 600 }}
        />
      </Link>
      <EstimateDescription id={estimateId} lines={estimateLines} />
    </View>
  );
}
