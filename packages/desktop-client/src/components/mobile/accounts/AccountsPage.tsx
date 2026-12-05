import { forwardRef, useCallback, useRef } from 'react';
import type { ComponentPropsWithoutRef } from 'react';
import type { DragItem } from 'react-aria';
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
import type { AccountEntity } from '@actual-app/core/types/models';
import { css } from '@emotion/css';

import { useMoveAccountMutation, useSyncAndDownloadMutation } from '#accounts';
import { isAccountFailedSync } from '#accounts/syncStatus';
import { MOBILE_NAV_HEIGHT } from '#components/mobile/MobileNavTabs';
import { PullToRefresh } from '#components/mobile/PullToRefresh';
import { MobilePageHeader, Page } from '#components/Page';
import { CellValue, CellValueText } from '#components/spreadsheet/CellValue';
import { useAccounts } from '#hooks/useAccounts';
import { useLocalPref } from '#hooks/useLocalPref';
import { useNavigate } from '#hooks/useNavigate';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { replaceModal } from '#modals/modalsSlice';
import { useDispatch, useSelector } from '#redux';
import type { Binding, SheetFields } from '#spreadsheet';
import * as bindings from '#spreadsheet/bindings';

const ROW_HEIGHT = 52;
const SUMMARY_ROW_HEIGHT = 56;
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
        minHeight: isSummary ? SUMMARY_ROW_HEIGHT : styles.mobileMinHeight,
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
            ...styles.smallText,
            fontWeight: 600,
            color: theme.pageTextLight,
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
      <CellValue binding={amount} type="financial">
        {props => (
          <CellValueText<'account', SheetFieldName>
            {...props}
            style={{
              flexShrink: 0,
              fontSize: isSummary ? 20 : 13,
              fontWeight: 600,
              color: theme.pageText,
            }}
          />
        )}
      </CellValue>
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
  getBalanceQuery: (
    accountId: AccountEntity['id'],
  ) => Binding<'account', 'balance'>;
  onSelect: (account: AccountEntity) => void;
};

function AccountListItem({
  isUpdated,
  isPending,
  hasGutter,
  getBalanceQuery,
  onSelect,
  ...props
}: AccountListItemProps) {
  const { value: account } = props;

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
          <CellValue binding={getBalanceQuery(account.id)} type="financial">
            {props => (
              <CellValueText<'account', 'balance'>
                {...props}
                style={{
                  flexShrink: 0,
                  fontSize: 16,
                  fontWeight: 500,
                  color:
                    props.value > 0 ? theme.numberPositive : theme.pageText,
                }}
                data-testid="account-balance"
              />
            )}
          </CellValue>
        </Button>
      )}
    </ListBoxItem>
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
              aria-label={t('Add account')}
              style={{ margin: 10 }}
              onPress={onAddAccount}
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
            <AccountList
              aria-label={t('On budget accounts')}
              accounts={onBudgetAccounts}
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
            <AccountList
              aria-label={t('Off budget accounts')}
              accounts={offBudgetAccounts}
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

type AccountListProps = {
  'aria-label': string;
  accounts: AccountEntity[];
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

    const { dragAndDropHooks } = useDragAndDrop({
      getItems: keys =>
        [...keys].map(
          key =>
            ({
              'text/plain': key as AccountEntity['id'],
            }) as DragItem,
        ),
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
        const accountIdToMove = key as AccountEntity['id'];
        const targetAccountId = e.target.key as AccountEntity['id'];

        if (e.target.dropPosition === 'before') {
          moveAccount.mutate({
            id: accountIdToMove,
            targetId: targetAccountId,
          });
        } else if (e.target.dropPosition === 'after') {
          const targetAccountIndex = accounts.findIndex(
            account => account.id === e.target.key,
          );
          if (targetAccountIndex === -1) {
            throw new Error(
              `Internal error: account with ID ${targetAccountId} not found.`,
            );
          }

          const nextToTargetAccount = accounts[targetAccountIndex + 1];

          moveAccount.mutate({
            id: accountIdToMove,
            // Due to the way `moveAccount` works, we use the account next to the
            // actual target account here because `moveAccount` always shoves the
            // account *before* the target account.
            // On the other hand, using `null` as `targetId`moves the account
            // to the end of the list.
            targetId: nextToTargetAccount?.id || null,
          });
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
            hasGutter={showSyncDot}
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
        onOpenAccount={onOpenAccount}
        onSync={onSync}
      />
    </View>
  );
}
