import { forwardRef, Fragment, useCallback, useRef } from 'react';
import type { ComponentPropsWithoutRef, CSSProperties } from 'react';
import type { ItemDropTarget } from 'react-aria';
import {
  DropIndicator,
  ListBox,
  ListBoxItem,
  useDragAndDrop,
  VisuallyHidden,
} from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router';

import { Button } from '@actual-app/components/button';
import { AnimatedLoading } from '@actual-app/components/icons/AnimatedLoading';
import {
  SvgAdd,
  SvgCheveronDown,
  SvgCheveronRight,
  SvgExclamationSolid,
  SvgPiggyBank,
} from '@actual-app/components/icons/v1';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { TextOneLine } from '@actual-app/components/text-one-line';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type {
  AccountEntity,
  AccountGroupEntity,
} from '@actual-app/core/types/models';
import { css } from '@emotion/css';

import { useMoveAccountMutation, useSyncAndDownloadMutation } from '#accounts';
import { isAccountFailedSync } from '#accounts/syncStatus';
import { MOBILE_NAV_HEIGHT } from '#components/mobile/MobileNavTabs';
import { PullToRefresh } from '#components/mobile/PullToRefresh';
import { MobilePageHeader, Page } from '#components/Page';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { computeAccountMove } from '#components/sidebar/redesign/accountTreeMoves';
import { buildAccountSide } from '#components/sidebar/redesign/useSidebarAccountTree';
import type { GroupBucket } from '#components/sidebar/redesign/useSidebarAccountTree';
import { bucketKey } from '#components/sidebar/redesign/useSidebarCollapseState';
import { CellValue, CellValueText } from '#components/spreadsheet/CellValue';
import { AccountCurrencyFormat } from '#hooks/AccountCurrencyFormat';
import { useAccountGroups } from '#hooks/useAccountGroups';
import { useAccounts } from '#hooks/useAccounts';
import { useCurrentEstimateLines } from '#hooks/useCurrentEstimateLines';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useLocalPref } from '#hooks/useLocalPref';
import { useNavigate } from '#hooks/useNavigate';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { pushModal, replaceModal } from '#modals/modalsSlice';
import { useDispatch, useSelector } from '#redux';
import type { Binding, SheetFields } from '#spreadsheet';
import * as bindings from '#spreadsheet/bindings';

const ROW_HEIGHT = 50;
const SECTION_ROW_HEIGHT = 42;
const GROUP_ROW_HEIGHT = 40;
const GUTTER_WIDTH = 14;
const SYNC_DOT_SIZE = 8;

const rowClassName = css({
  backgroundColor: theme.tableBackground,
  '&[data-pressed]': { backgroundColor: theme.tableRowBackgroundHover },
});

const sectionRowClassName = css({
  backgroundColor: 'transparent',
  '&[data-pressed]': { backgroundColor: theme.tableRowBackgroundHover },
});

// Virtual account id for the all-accounts transaction list (/accounts/all)
export const ALL_ACCOUNTS_ID = 'all';

type AccountHeaderProps<SheetFieldName extends SheetFields<'account'>> = {
  id: string;
  name: string;
  amount: Binding<'account', SheetFieldName>;
  isSummary?: boolean;
  isExpanded?: boolean;
  onPress?: () => void;
};

function AccountHeader<SheetFieldName extends SheetFields<'account'>>({
  id,
  name,
  amount,
  isSummary = false,
  isExpanded,
  onPress,
}: AccountHeaderProps<SheetFieldName>) {
  const navigate = useNavigate();
  // On and off budget sections show their converted total at current rates.
  const [estimate] = useCurrentEstimateLines({
    accountId: id === 'onbudget' || id === 'offbudget' ? id : 'none',
  });

  const isToggle = isExpanded != null;
  const ToggleCheveron = isExpanded ? SvgCheveronDown : SvgCheveronRight;

  return (
    <Button
      variant="bare"
      aria-expanded={isExpanded}
      onPress={onPress ? onPress : () => navigate(`/accounts/${id}`)}
      className={isSummary ? rowClassName : sectionRowClassName}
      style={{
        flexShrink: 0,
        width: '100%',
        minHeight: isSummary ? ROW_HEIGHT : SECTION_ROW_HEIGHT,
        justifyContent: 'space-between',
        gap: spacing.sm,
        padding: `${spacing.sm}px ${spacing.lg}px`,
        borderRadius: 0,
        borderBottom: `1px solid ${theme.tableBorder}`,
      }}
    >
      {isToggle && (
        <ToggleCheveron
          style={{ flexShrink: 0, color: theme.pageTextLight }}
          width={GUTTER_WIDTH}
          height={GUTTER_WIDTH}
        />
      )}
      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
        }}
      >
        <TextOneLine
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: isSummary ? theme.pageTextLight : theme.pageText,
          }}
          data-testid="name"
        >
          {name}
        </TextOneLine>
        {!isToggle && (
          <SvgCheveronRight
            style={{ flexShrink: 0, color: theme.pageTextLight }}
            width={GUTTER_WIDTH}
            height={GUTTER_WIDTH}
          />
        )}
      </View>
      <View style={{ flexShrink: 0, alignItems: 'flex-end' }}>
        <CellValue binding={amount} type="financial">
          {props => (
            <CellValueText<'account', SheetFieldName>
              {...props}
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: theme.pageText,
              }}
            />
          )}
        </CellValue>
        {estimate && <EstimateText>{estimate}</EstimateText>}
      </View>
    </Button>
  );
}

type SyncIndicatorProps = {
  account: AccountEntity;
  isPending: boolean;
};

function SyncIndicator({ account, isPending }: SyncIndicatorProps) {
  const { t } = useTranslation();

  if (account.bank == null) {
    return null;
  }

  let label = account.bank_sync_status === 'ok' ? t('Synced') : t('Linked');
  let indicator = (
    <View
      aria-hidden
      style={{
        width: SYNC_DOT_SIZE,
        height: SYNC_DOT_SIZE,
        borderRadius: SYNC_DOT_SIZE,
        backgroundColor: theme.sidebarItemBackgroundPositive,
      }}
    />
  );
  if (isPending) {
    label = t('Syncing');
    indicator = (
      <AnimatedLoading
        aria-hidden
        width={GUTTER_WIDTH}
        height={GUTTER_WIDTH}
        style={{ color: theme.pageTextLight }}
      />
    );
  } else if (isAccountFailedSync(account)) {
    label = t('Sync error');
    indicator = (
      <SvgExclamationSolid
        aria-hidden
        width={GUTTER_WIDTH}
        height={GUTTER_WIDTH}
        style={{ color: theme.errorText }}
      />
    );
  }

  return (
    <View data-testid="account-sync-status">
      {indicator}
      <VisuallyHidden>{label}</VisuallyHidden>
    </View>
  );
}

type AccountListItemProps = ComponentPropsWithoutRef<
  typeof ListBoxItem<AccountEntity>
> & {
  isUpdated: boolean;
  isPending: boolean;
  hasGutter: boolean;
  isIndented: boolean;
  getBalanceQuery: (
    accountId: AccountEntity['id'],
  ) => Binding<'account', 'balance'>;
  onSelect: (account: AccountEntity) => void;
};

function AccountListItem({
  isUpdated,
  isPending,
  hasGutter,
  isIndented,
  getBalanceQuery,
  onSelect,
  ...props
}: AccountListItemProps) {
  const { value: account } = props;
  const [estimate] = useCurrentEstimateLines({ account });

  if (!account) {
    return null;
  }

  return (
    <ListBoxItem
      textValue={account.name}
      className={css({
        borderBottom: `1px solid ${theme.tableBorder}`,
      })}
      {...props}
    >
      {itemProps => (
        <Button
          {...itemProps}
          variant="bare"
          className={rowClassName}
          style={{
            minHeight: ROW_HEIGHT,
            width: '100%',
            justifyContent: 'space-between',
            gap: spacing.sm,
            padding: `${spacing.sm}px ${spacing.lg}px`,
            paddingLeft: isIndented ? spacing.lg * 2 : spacing.lg,
            borderRadius: 0,
          }}
          data-testid="account-list-item"
          onPress={() => onSelect(account)}
        >
          {hasGutter && (
            <View
              style={{
                flexShrink: 0,
                width: GUTTER_WIDTH,
                alignItems: 'center',
              }}
            >
              <SyncIndicator account={account} isPending={isPending} />
            </View>
          )}
          <TextOneLine
            style={{
              flex: 1,
              textAlign: 'left',
              fontSize: 16,
              fontWeight: isUpdated ? 700 : 400,
              color: theme.pageText,
            }}
            data-testid="account-name"
          >
            {account.name}
          </TextOneLine>
          {/* A foreign account shows its native balance in its currency,
              with its current-rate estimate beneath. */}
          <View style={{ flexShrink: 0, alignItems: 'flex-end' }}>
            <AccountCurrencyFormat account={account}>
              <CellValue<'account', 'balance' | 'nativeBalance'>
                binding={
                  account.currency
                    ? bindings.accountNativeBalance(account.id)
                    : getBalanceQuery(account.id)
                }
                type="financial"
              >
                {props => (
                  <CellValueText<'account', 'balance' | 'nativeBalance'>
                    {...props}
                    style={{
                      fontSize: 16,
                      fontWeight: 400,
                      color: theme.pageText,
                    }}
                    data-testid="account-balance"
                  />
                )}
              </CellValue>
            </AccountCurrencyFormat>
            {estimate && <EstimateText>{estimate}</EstimateText>}
          </View>
        </Button>
      )}
    </ListBoxItem>
  );
}

function EstimateText({ children }: { children: string }) {
  return (
    <Text
      style={{
        fontSize: 12,
        color: theme.pageTextSubdued,
        maxWidth: '50vw',
        textAlign: 'right',
      }}
    >
      <PrivacyFilter>{children}</PrivacyFilter>
    </Text>
  );
}

function EmptyMessage({ onAddAccount }: { onAddAccount: () => void }) {
  return (
    <View
      style={{
        minHeight: `calc(100vh - ${MOBILE_NAV_HEIGHT}px - 140px)`,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 30,
        gap: 15,
      }}
    >
      <SvgPiggyBank
        width={70}
        height={70}
        style={{ color: theme.pageTextSubdued }}
      />
      <Text
        style={{
          ...styles.largeText,
          fontWeight: 600,
          textAlign: 'center',
        }}
      >
        <Trans>Add your first account</Trans>
      </Text>
      <Text
        style={{
          ...styles.text,
          textAlign: 'center',
          color: theme.pageTextLight,
          lineHeight: 1.5,
          maxWidth: 340,
        }}
      >
        <Trans>
          Accounts hold your transactions, like everyday spending, savings,
          credit cards, or cash. Add one to start tracking your money.
        </Trans>
      </Text>
      <Button
        variant="primary"
        style={{
          padding: '12px 20px',
          fontSize: 15,
          minHeight: styles.mobileMinHeight,
          marginTop: 10,
        }}
        onPress={onAddAccount}
      >
        <Trans>Add account</Trans>
      </Button>
    </View>
  );
}

type AllAccountListProps = {
  accounts: AccountEntity[];
  getAccountBalance: (
    accountId: AccountEntity['id'],
  ) => Binding<'account', 'balance'>;
  getAllAccountsBalance: () => Binding<'account', 'accounts-balance'>;
  getOnBudgetBalance: () => Binding<'account', 'onbudget-accounts-balance'>;
  getOffBudgetBalance: () => Binding<'account', 'offbudget-accounts-balance'>;
  getClosedAccountsBalance: () => Binding<'account', 'closed-accounts-balance'>;
  onAddAccount: () => void;
  onAddAccountOrGroup: () => void;
  onOpenAccount: (account: AccountEntity) => void;
  onSync: () => Promise<void>;
};

function AllAccountList({
  accounts,
  getAccountBalance,
  getAllAccountsBalance,
  getOnBudgetBalance,
  getOffBudgetBalance,
  getClosedAccountsBalance,
  onAddAccount,
  onAddAccountOrGroup,
  onOpenAccount,
  onSync,
}: AllAccountListProps) {
  const { t } = useTranslation();
  const onBudgetAccounts = accounts.filter(
    account => account.offbudget === 0 && account.closed === 0,
  );
  const offBudgetAccounts = accounts.filter(
    account => account.offbudget === 1 && account.closed === 0,
  );
  const closedAccounts = accounts.filter(account => account.closed === 1);
  const hasLinkedAccounts = accounts.some(account => account.bank != null);

  const isAccountGroupsEnabled = useFeatureFlag('newSidebarUI');
  const { data: accountGroups = [] } = useAccountGroups();
  const groups = isAccountGroupsEnabled ? accountGroups : [];
  const groupIds = new Set(groups.map(group => group.id));
  const onBudget = buildAccountSide(onBudgetAccounts, groups);
  const offBudget = buildAccountSide(offBudgetAccounts, groups);

  const closedAccountsRef = useRef<HTMLDivElement | null>(null);
  const [showClosedAccounts, setShowClosedAccountsPref] = useLocalPref(
    'ui.showClosedAccounts',
  );

  const onToggleClosedAccounts = () => {
    const toggledState = !showClosedAccounts;
    setShowClosedAccountsPref(toggledState);
    if (toggledState) {
      // Make sure to scroll to the closed accounts when the user presses
      // on the account header, otherwise it's not clear that the accounts are there.
      // Delay the scroll until the component is rendered, otherwise the scroll
      // won't work.
      setTimeout(() => {
        closedAccountsRef.current?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  };

  return (
    <Page
      header={
        <MobilePageHeader
          title={t('Accounts')}
          rightContent={
            <Button
              variant="bare"
              aria-label={
                isAccountGroupsEnabled
                  ? t('Add account or group')
                  : t('Add account')
              }
              style={{ margin: 10 }}
              onPress={
                isAccountGroupsEnabled ? onAddAccountOrGroup : onAddAccount
              }
            >
              <SvgAdd width={20} height={20} />
            </Button>
          }
        />
      }
      padding={0}
    >
      {accounts.length === 0 ? (
        <EmptyMessage onAddAccount={onAddAccount} />
      ) : (
        <PullToRefresh onRefresh={onSync}>
          <View
            role="region"
            aria-label={t('Account list')}
            style={{ paddingBottom: MOBILE_NAV_HEIGHT }}
          >
            <AccountHeader
              id={ALL_ACCOUNTS_ID}
              name={t('All accounts')}
              amount={getAllAccountsBalance()}
              isSummary
            />
            {onBudgetAccounts.length > 0 && (
              <AccountHeader
                id="onbudget"
                name={t('On budget')}
                amount={getOnBudgetBalance()}
              />
            )}
            <AccountSide
              aria-label={t('On budget accounts')}
              side="on"
              buckets={onBudget.buckets}
              accounts={accounts}
              groupIds={groupIds}
              showSyncDot={hasLinkedAccounts}
              getAccountBalance={getAccountBalance}
              onOpenAccount={onOpenAccount}
            />
            {offBudgetAccounts.length > 0 && (
              <AccountHeader
                id="offbudget"
                name={t('Off budget')}
                amount={getOffBudgetBalance()}
              />
            )}
            <AccountSide
              aria-label={t('Off budget accounts')}
              side="off"
              buckets={offBudget.buckets}
              accounts={accounts}
              groupIds={groupIds}
              showSyncDot={hasLinkedAccounts}
              getAccountBalance={getAccountBalance}
              onOpenAccount={onOpenAccount}
            />
            {closedAccounts.length > 0 && (
              <AccountHeader
                id="closed"
                name={t('Closed')}
                onPress={onToggleClosedAccounts}
                amount={getClosedAccountsBalance()}
                isExpanded={showClosedAccounts === true}
              />
            )}
            {showClosedAccounts && (
              <AccountList
                aria-label={t('Closed accounts')}
                accounts={closedAccounts}
                allAccounts={accounts}
                groupIds={groupIds}
                dragType={accountDragType('closed')}
                showSyncDot={hasLinkedAccounts}
                getAccountBalance={getAccountBalance}
                onOpenAccount={onOpenAccount}
                ref={el => {
                  if (el) closedAccountsRef.current = el;
                }}
              />
            )}
          </View>
        </PullToRefresh>
      )}
    </Page>
  );
}

function accountDragType(section: 'on' | 'off' | 'closed') {
  return `actual/account-${section}`;
}

type AccountSideProps = {
  'aria-label': string;
  side: 'on' | 'off';
  buckets: GroupBucket[];
  accounts: AccountEntity[];
  groupIds: ReadonlySet<AccountGroupEntity['id']>;
  showSyncDot: boolean;
  getAccountBalance: (
    accountId: AccountEntity['id'],
  ) => Binding<'account', 'balance'>;
  onOpenAccount: (account: AccountEntity) => void;
};

function AccountSide({
  'aria-label': ariaLabel,
  side,
  buckets,
  accounts,
  groupIds,
  showSyncDot,
  getAccountBalance,
  onOpenAccount,
}: AccountSideProps) {
  const dispatch = useDispatch();
  const [openState = {}, setOpenState] = useLocalPref(
    'sidebar.accountsOpenState',
  );
  const dragType = accountDragType(side);

  return (
    <>
      {buckets.map(bucket => {
        if (bucket.group == null) {
          return (
            <AccountList
              key="ungrouped"
              aria-label={ariaLabel}
              accounts={bucket.accounts}
              allAccounts={accounts}
              groupIds={groupIds}
              dragType={dragType}
              showSyncDot={showSyncDot}
              getAccountBalance={getAccountBalance}
              onOpenAccount={onOpenAccount}
            />
          );
        }

        const key = bucketKey(side, bucket);
        const isOpen = openState[key] ?? true;
        const groupId = bucket.group.id;
        return (
          <Fragment key={groupId}>
            <AccountGroupRow
              name={bucket.group.name}
              amount={bindings.accountGroupBalance(
                bucket.group.id,
                side === 'off',
              )}
              accountCount={bucket.accounts.length}
              isOpen={isOpen}
              onToggle={() => setOpenState({ ...openState, [key]: !isOpen })}
              onOpenMenu={() =>
                dispatch(
                  pushModal({
                    modal: {
                      name: 'account-group-menu',
                      options: { groupId, isOffBudget: side === 'off' },
                    },
                  }),
                )
              }
            />
            {isOpen && (
              <AccountList
                aria-label={bucket.group.name}
                accounts={bucket.accounts}
                allAccounts={accounts}
                groupIds={groupIds}
                dragType={dragType}
                isIndented
                showSyncDot={showSyncDot}
                getAccountBalance={getAccountBalance}
                onOpenAccount={onOpenAccount}
              />
            )}
          </Fragment>
        );
      })}
    </>
  );
}

type AccountGroupRowProps = {
  name: string;
  amount: Binding<'account', `account-group-balance-${string}`>;
  accountCount: number;
  isOpen: boolean;
  onToggle: () => void;
  onOpenMenu: () => void;
};

function AccountGroupRow({
  name,
  amount,
  accountCount,
  isOpen,
  onToggle,
  onOpenMenu,
}: AccountGroupRowProps) {
  const { t } = useTranslation();
  const Cheveron = isOpen ? SvgCheveronDown : SvgCheveronRight;
  const textStyle: CSSProperties = {
    fontSize: 15,
    fontWeight: 500,
    color: theme.pageText,
  };

  return (
    <View
      data-testid="account-group"
      onClick={onToggle}
      style={{
        flexShrink: 0,
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: GROUP_ROW_HEIGHT,
        paddingRight: spacing.lg,
        backgroundColor: `color-mix(in srgb, ${theme.tableBackground}, ${theme.mobilePageBackground})`,
        borderBottom: `1px solid ${theme.tableBorder}`,
      }}
    >
      <Button
        variant="bare"
        aria-expanded={isOpen}
        aria-label={
          isOpen
            ? t('Collapse {{group}}', { group: name })
            : t('Expand {{group}}', { group: name })
        }
        onPress={onToggle}
        style={{
          flexShrink: 0,
          alignSelf: 'stretch',
          paddingLeft: spacing.lg,
          paddingRight: spacing.sm,
          borderRadius: 0,
        }}
      >
        <Cheveron
          style={{ flexShrink: 0, color: theme.pageTextLight }}
          width={GUTTER_WIDTH}
          height={GUTTER_WIDTH}
        />
      </Button>
      <Button
        variant="bare"
        aria-haspopup="dialog"
        onPress={onOpenMenu}
        style={{
          flexShrink: 1,
          minWidth: 0,
          alignSelf: 'stretch',
          padding: 0,
          borderRadius: 0,
        }}
      >
        <TextOneLine style={textStyle}>{name}</TextOneLine>
      </Button>
      {!isOpen && (
        <Text
          style={{
            ...styles.smallText,
            flexShrink: 0,
            marginLeft: spacing.sm,
            color: theme.pageTextLight,
          }}
        >
          {t('{{count}} accounts', { count: accountCount })}
        </Text>
      )}
      <View style={{ flex: 1, minWidth: spacing.sm }} />
      <CellValue binding={amount} type="financial">
        {props => (
          <CellValueText<'account', `account-group-balance-${string}`>
            {...props}
            style={{ ...textStyle, flexShrink: 0 }}
          />
        )}
      </CellValue>
    </View>
  );
}

type AccountListProps = {
  'aria-label': string;
  accounts: AccountEntity[];
  allAccounts: AccountEntity[];
  groupIds: ReadonlySet<AccountGroupEntity['id']>;
  dragType: string;
  isIndented?: boolean;
  showSyncDot: boolean;
  getAccountBalance: (
    accountId: AccountEntity['id'],
  ) => Binding<'account', 'balance'>;
  onOpenAccount: (account: AccountEntity) => void;
};

const AccountList = forwardRef<HTMLDivElement, AccountListProps>(
  (
    {
      'aria-label': ariaLabel,
      accounts,
      allAccounts,
      groupIds,
      dragType,
      isIndented = false,
      showSyncDot,
      getAccountBalance: getBalanceBinding,
      onOpenAccount,
    }: AccountListProps,
    ref,
  ) => {
    const syncingAccountIds = useSelector(
      state => state.account.accountsSyncing,
    );
    const updatedAccounts = useSelector(state => state.account.updatedAccounts);

    const moveAccount = useMoveAccountMutation();

    const onMove = (draggedId: AccountEntity['id'], target: ItemDropTarget) => {
      if (target.dropPosition === 'on') {
        return;
      }
      const move = computeAccountMove({
        accounts: allAccounts,
        liveGroupIds: groupIds,
        draggedId,
        target: {
          kind: 'account',
          accountId: String(target.key),
          position: target.dropPosition,
        },
      });
      if (move != null) {
        moveAccount.mutate(move);
      }
    };

    const { dragAndDropHooks } = useDragAndDrop({
      getItems: keys =>
        [...keys].map(key => ({
          [dragType]: String(key),
          'text/plain': String(key),
        })),
      acceptedDragTypes: [dragType],
      renderDropIndicator: target => {
        return (
          <DropIndicator
            target={target}
            className={css({
              '&[data-drop-target]': {
                height: 4,
                backgroundColor: theme.tableBorderSeparator,
                opacity: 1,
                borderRadius: 4,
              },
            })}
          />
        );
      },
      onReorder: e => {
        const [key] = e.keys;
        onMove(String(key), e.target);
      },
      onInsert: async e => {
        const [item] = e.items;
        if (item?.kind === 'text') {
          onMove(await item.getText(dragType), e.target);
        }
      },
    });
    return (
      <ListBox
        aria-label={ariaLabel}
        items={accounts}
        dependencies={[syncingAccountIds, updatedAccounts, showSyncDot]}
        dragAndDropHooks={dragAndDropHooks}
        ref={ref}
        style={{
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {account => (
          <AccountListItem
            key={account.id}
            id={account.id}
            value={account}
            isUpdated={updatedAccounts && updatedAccounts.includes(account.id)}
            isPending={syncingAccountIds.includes(account.id)}
            hasGutter={isIndented || showSyncDot}
            isIndented={isIndented}
            getBalanceQuery={getBalanceBinding}
            onSelect={onOpenAccount}
          />
        )}
      </ListBox>
    );
  },
);

AccountList.displayName = 'AccountList';

export function AccountsPage() {
  const location = useLocation();
  const dispatch = useDispatch();
  const { data: accounts = [] } = useAccounts();
  const [_numberFormat] = useSyncedPref('numberFormat');
  const numberFormat = _numberFormat || 'comma-dot';
  const [hideFraction] = useSyncedPref('hideFraction');

  const navigate = useNavigate();

  const onOpenAccount = useCallback(
    (account: AccountEntity) => {
      void navigate(`/accounts/${account.id}`);
    },
    [navigate],
  );

  const onAddAccount = useCallback(() => {
    dispatch(replaceModal({ modal: { name: 'add-account', options: {} } }));
  }, [dispatch]);

  const onAddAccountOrGroup = useCallback(() => {
    dispatch(pushModal({ modal: { name: 'add-account-menu' } }));
  }, [dispatch]);

  const syncAndDownload = useSyncAndDownloadMutation();
  const onSync = useCallback(async () => {
    syncAndDownload.mutate({});
  }, [syncAndDownload]);

  // Drill-downs (e.g. report activity) land on /accounts with filter
  // conditions in the location state; show them as filtered transactions.
  const filterConditions = location?.state?.filterConditions || [];
  if (filterConditions.length > 0) {
    return (
      <Navigate
        to={`/accounts/${ALL_ACCOUNTS_ID}`}
        state={location.state}
        replace
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <AllAccountList
        // This key forces the whole table rerender when the number
        // format changes
        key={numberFormat + hideFraction}
        accounts={accounts}
        getAccountBalance={bindings.accountBalance}
        getAllAccountsBalance={bindings.allAccountBalance}
        getOnBudgetBalance={bindings.onBudgetAccountBalance}
        getOffBudgetBalance={bindings.offBudgetAccountBalance}
        getClosedAccountsBalance={bindings.closedAccountBalance}
        onAddAccount={onAddAccount}
        onAddAccountOrGroup={onAddAccountOrGroup}
        onOpenAccount={onOpenAccount}
        onSync={onSync}
      />
    </View>
  );
}
