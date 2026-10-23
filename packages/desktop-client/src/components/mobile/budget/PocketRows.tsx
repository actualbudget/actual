import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import type {
  CategoryPocketsMonth,
  PocketMonth,
} from '@actual-app/core/server/budget/pocket-readers';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  CategoryEntity,
  CategoryGroupEntity,
} from '@actual-app/core/types/models';

import type { CategoryMonthProps } from '#components/budget';
import { PocketBudgetInput } from '#components/budget/PocketBudgetInput';
import {
  Amount,
  GroupAmount,
  NativeAmount,
  PocketLabels,
  useOpenPocket,
  usePocketLabels,
  useSlotName,
} from '#components/budget/pocketDisplay';
import type { GroupTotals } from '#components/budget/pocketDisplay';
import { usePocketBacking } from '#hooks/useCategoryPockets';
import type { PocketBacking } from '#hooks/useCategoryPockets';
import { useGroupBudgetActions } from '#hooks/useGroupBudgetActions';
import { useLocalPref } from '#hooks/useLocalPref';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { pushModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

import { getColumnWidth, ROW_HEIGHT } from './BudgetTable';

type Columns = { show3Columns: boolean; showBudgetedColumn: boolean };

/** Three amounts in the budget table's columns, as the category cells lay them out. */
function AmountColumns({
  show3Columns,
  showBudgetedColumn,
  amounts,
}: Columns & { amounts: [ReactNode, ReactNode, ReactNode] }) {
  const width = getColumnWidth({ show3Columns });
  const shown = [
    show3Columns || showBudgetedColumn,
    show3Columns || !showBudgetedColumn,
    true,
  ];
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
      {amounts.map((amount, index) => (
        <View
          key={index}
          style={{
            ...(!shown[index] && { display: 'none' }),
            width,
            alignItems: 'flex-end',
            justifyContent: 'center',
            paddingRight: 5,
          }}
        >
          {amount}
        </View>
      ))}
    </View>
  );
}

/** A category with pockets: its totals in the budget currency, read only. */
export function PocketParentCells({
  entry,
  ...columns
}: Columns & { entry: CategoryPocketsMonth }) {
  const { t } = useTranslation();
  return (
    <View role="group" aria-label={t('Category totals in the budget currency')}>
      <AmountColumns
        {...columns}
        amounts={[
          <Amount value={entry.budgeted} style={amountStyle} />,
          <Amount value={entry.spent} style={amountStyle} />,
          <Amount value={entry.balance} style={amountStyle} />,
        ]}
      />
    </View>
  );
}

const amountStyle: CSSProperties = { ...styles.smallText, fontWeight: 600 };

/**
 * A group with pocket categories: the sum of what they display, read only.
 * Its budget menu still sets only budget-currency amounts.
 */
export function PocketGroupCells({
  group,
  month,
  totals,
  onBudgetAction,
  ...columns
}: Columns & {
  group: CategoryGroupEntity;
  month: string;
  totals: GroupTotals;
  onBudgetAction?: CategoryMonthProps['onBudgetAction'];
}) {
  const { t } = useTranslation();
  const budgeted = (
    <GroupAmount total={totals.budgeted} style={groupAmountStyle} />
  );
  return (
    <View
      role="group"
      aria-label={t('{{group}} totals', { group: group.name })}
      style={{ paddingRight: 5 }}
    >
      <AmountColumns
        {...columns}
        amounts={[
          onBudgetAction && !group.hidden ? (
            <GroupBudgetButton
              group={group}
              month={month}
              onBudgetAction={onBudgetAction}
            >
              {budgeted}
            </GroupBudgetButton>
          ) : (
            budgeted
          ),
          <GroupAmount total={totals.spent} style={groupAmountStyle} />,
          <GroupAmount total={totals.balance} style={groupAmountStyle} />,
        ]}
      />
    </View>
  );
}

function GroupBudgetButton({
  group,
  month,
  onBudgetAction,
  children,
}: {
  group: CategoryGroupEntity;
  month: string;
  onBudgetAction: CategoryMonthProps['onBudgetAction'];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { actions } = useGroupBudgetActions(group, month, onBudgetAction);
  return (
    <Button
      variant="bare"
      style={{ paddingRight: 0 }}
      aria-label={t('Open budget menu for {{groupName}} group', {
        groupName: group.name,
      })}
      onPress={() =>
        dispatch(
          pushModal({
            modal: {
              name: 'envelope-group-budget-menu',
              options: { groupId: group.id, month, ...actions },
            },
          }),
        )
      }
    >
      {children}
    </Button>
  );
}

const groupAmountStyle: CSSProperties = { fontSize: 12, fontWeight: 500 };

function childRowStyle(month: string): CSSProperties {
  return {
    minHeight: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 5,
    borderBottomWidth: 1,
    borderColor: theme.tableBorder,
    backgroundColor: monthUtils.isCurrentMonth(month)
      ? theme.budgetCurrentMonth
      : theme.budgetOtherMonth,
  };
}

/**
 * The base slot (editable budget-currency cells) and each currency slot of
 * a category with pockets. A currency slot opens its details and actions.
 */
export function PocketSlotRows({
  category,
  month,
  entry,
  baseCells,
  ...columns
}: Columns & {
  category: CategoryEntity;
  month: string;
  entry: CategoryPocketsMonth;
  baseCells: ReactNode;
}) {
  const [budgetCurrency = ''] = useSyncedPref('defaultCurrencyCode');
  const [showHidden = false] = useLocalPref('budget.showHiddenCategories');
  const backing = usePocketBacking(month);
  return (
    <>
      {/* A reader without the field predates base visibility: shown. */}
      {(entry.baseSlot?.shown ?? true) && (
        <View style={childRowStyle(month)}>
          <Text style={labelStyle}>{budgetCurrency}</Text>
          {baseCells}
        </View>
      )}
      {entry.pockets
        .filter(pocket => showHidden || !pocket.hidden)
        .map(pocket => (
          <SlotRow
            key={pocket.id}
            category={category}
            month={month}
            pocket={pocket}
            backing={backing.get(pocket.currency)}
            {...columns}
          />
        ))}
    </>
  );
}

const labelStyle: CSSProperties = {
  ...styles.smallText,
  color: theme.pageTextSubdued,
};

function SlotRow({
  category,
  month,
  pocket,
  backing,
  ...columns
}: Columns & {
  category: CategoryEntity;
  month: string;
  pocket: PocketMonth;
  backing: PocketBacking | undefined;
}) {
  const { t } = useTranslation();
  const name = useSlotName(category.name, pocket.currency, month);
  const labels = usePocketLabels(pocket, backing);
  const openPocket = useOpenPocket();
  const native = (value: number | null) => (
    <NativeAmount
      value={value}
      currency={pocket.currency}
      precision={pocket.precision}
      style={styles.smallText}
    />
  );
  return (
    <View
      role="group"
      aria-label={name}
      style={{
        ...childRowStyle(month),
        width: '100%',
        borderRadius: 0,
        opacity: pocket.hidden ? 0.5 : undefined,
      }}
    >
      <View style={{ alignItems: 'flex-start' }}>
        <Text style={labelStyle}>{pocket.currency}</Text>
        <PocketLabels labels={labels} />
      </View>
      <AmountColumns
        {...columns}
        amounts={[
          <PocketBudgetInput pocket={pocket} month={month} name={name} />,
          native(pocket.spent),
          <Button
            variant="bare"
            aria-label={t('Details and actions for {{name}}', { name })}
            onPress={() => openPocket(category.id, pocket.id, month)}
            style={{ padding: 0, justifyContent: 'flex-end' }}
          >
            {native(pocket.balance)}
          </Button>,
        ]}
      />
    </View>
  );
}
