// @ts-strict-ignore
import React, { memo, useRef, useState } from 'react';
import type { ComponentProps, CSSProperties, MouseEvent } from 'react';
import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgCheveronDown } from '@actual-app/components/icons/v1';
import {
  SvgArrowsSynchronize,
  SvgCalendar3,
} from '@actual-app/components/icons/v2';
import { Popover } from '@actual-app/components/popover';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import { css } from '@emotion/css';
import { t } from 'i18next';

import { BalanceWithCarryover } from '#components/budget/BalanceWithCarryover';
import { CategoryTotalMonth } from '#components/budget/CategoryTotalMonth';
import { GoalStatus } from '#components/budget/GoalStatus';
import { makeAmountGrey } from '#components/budget/util';
import { ConvertedSpendingHint } from '#components/currency/ConvertedSpendingHint';
import { NotesButton } from '#components/NotesButton';
import { CellValue, CellValueText } from '#components/spreadsheet/CellValue';
import { Field, SheetCell } from '#components/table';
import type { SheetCellProps } from '#components/table';
import { useCategoryScheduleGoalTemplateIndicator } from '#hooks/useCategoryScheduleGoalTemplateIndicator';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useFormat } from '#hooks/useFormat';
import { useGroupBudgetActions } from '#hooks/useGroupBudgetActions';
import { useNavigate } from '#hooks/useNavigate';
import { useSheetValue } from '#hooks/useSheetValue';
import { useUndo } from '#hooks/useUndo';
import type { Binding, SheetFields } from '#spreadsheet';
import { trackingBudget } from '#spreadsheet/bindings';
import type { CategoryGroupMonthProps, CategoryMonthProps } from '..';

import { BalanceMenu } from './BalanceMenu';
import { BudgetMenu } from './BudgetMenu';

export const useTrackingSheetValue = <
  FieldName extends SheetFields<'tracking-budget'>,
>(
  binding: Binding<'tracking-budget', FieldName>,
) => {
  return useSheetValue(binding);
};

const TrackingCellValue = <FieldName extends SheetFields<'tracking-budget'>>(
  props: ComponentProps<typeof CellValue<'tracking-budget', FieldName>>,
) => {
  return <CellValue {...props} />;
};

const TrackingSheetCell = <FieldName extends SheetFields<'tracking-budget'>>(
  props: SheetCellProps<'tracking-budget', FieldName>,
) => {
  return <SheetCell {...props} />;
};

const headerLabelStyle: CSSProperties = {
  flex: 1,
  padding: '0 5px',
  textAlign: 'right',
};

const cellStyle: CSSProperties = {
  color: theme.tableHeaderText,
  fontWeight: 600,
};

export const BudgetTotalsMonth = memo(function BudgetTotalsMonth() {
  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        marginRight: styles.monthRightPadding,
        paddingTop: 10,
        paddingBottom: 10,
      }}
    >
      <View style={headerLabelStyle}>
        <Text style={{ color: theme.tableHeaderText }}>
          <Trans>Budgeted</Trans>
        </Text>
        <TrackingCellValue
          binding={trackingBudget.totalBudgetedExpense}
          type="financial"
        >
          {props => <CellValueText {...props} style={cellStyle} />}
        </TrackingCellValue>
      </View>
      <View style={headerLabelStyle}>
        <Text style={{ color: theme.tableHeaderText }}>
          <Trans>Spent</Trans>
        </Text>
        <TrackingCellValue binding={trackingBudget.totalSpent} type="financial">
          {props => <CellValueText {...props} style={cellStyle} />}
        </TrackingCellValue>
      </View>
      <View style={headerLabelStyle}>
        <Text style={{ color: theme.tableHeaderText }}>
          <Trans>Balance</Trans>
        </Text>
        <TrackingCellValue
          binding={trackingBudget.totalLeftover}
          type="financial"
        >
          {props => <CellValueText {...props} style={cellStyle} />}
        </TrackingCellValue>
      </View>
    </View>
  );
});

export function IncomeHeaderMonth() {
  return (
    <View
      style={{
        flexDirection: 'row',
        marginRight: styles.monthRightPadding,
        paddingBottom: 5,
      }}
    >
      <View style={headerLabelStyle}>
        <Text style={{ color: theme.tableHeaderText }}>
          <Trans>Budgeted</Trans>
        </Text>
      </View>
      <View style={headerLabelStyle}>
        <Text style={{ color: theme.tableHeaderText }}>
          <Trans>Received</Trans>
        </Text>
      </View>
    </View>
  );
}

export const GroupMonth = memo(function GroupMonth({
  month,
  group,
  onBudgetAction,
}: CategoryGroupMonthProps) {
  const { id } = group;
  const canOpenBudgetMenu = !!onBudgetAction && !group.hidden;

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({
    crossOffset: 0,
    offset: 0,
  });
  const triggerRef = useRef(null);

  const onMenuAction = (
    ...args: Parameters<NonNullable<typeof onBudgetAction>>
  ) => {
    onBudgetAction?.(...args);
    setMenuOpen(false);
  };

  const { actions, onCopyUntilYearEnd } = useGroupBudgetActions(
    group,
    month,
    onMenuAction,
  );

  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        backgroundColor: monthUtils.isCurrentMonth(month)
          ? theme.budgetHeaderCurrentMonth
          : theme.budgetHeaderOtherMonth,
        '& .hover-visible': {
          opacity: 0,
          transition: 'opacity .25s',
        },
        '&:hover .hover-visible, & .hover-expand:focus-within .hover-visible, & .force-visible .hover-visible':
          {
            opacity: 1,
          },
        '& .hover-expand': {
          maxWidth: 0,
          overflow: 'hidden',
          transition: 'max-width 0s .25s',
        },
        '&:hover .hover-expand, & .hover-expand:focus-within, & .hover-expand.force-visible':
          {
            maxWidth: '300px',
            overflow: 'visible',
            transition: 'max-width 0s linear 0s',
          },
      }}
    >
      <View
        ref={triggerRef}
        style={{ flex: 1, flexDirection: 'row' }}
        onContextMenu={e => {
          if (!canOpenBudgetMenu) return;
          e.preventDefault();
          // Context menu events from the portaled menu also bubble to this cell.
          if (menuOpen) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setMenuPosition({
            crossOffset: e.clientX - rect.left,
            offset: e.clientY - rect.bottom,
          });
          setMenuOpen(true);
        }}
      >
        {canOpenBudgetMenu && (
          <View
            className={`hover-expand ${menuOpen ? 'force-visible' : ''}`}
            style={{
              flexDirection: 'row',
              flexShrink: 0,
              paddingLeft: 3,
              alignItems: 'center',
              justifyContent: 'center',
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: theme.tableBorder,
            }}
          >
            <Button
              variant="bare"
              aria-label={t('Open budget menu for {{groupName}} group', {
                groupName: group.name,
              })}
              onPress={() => {
                setMenuPosition({ crossOffset: 2, offset: -4 });
                setMenuOpen(true);
              }}
              style={{
                padding: 3,
              }}
            >
              <SvgCheveronDown
                width={14}
                height={14}
                className="hover-visible"
              />
            </Button>

            <Popover
              triggerRef={triggerRef}
              isOpen={menuOpen}
              onOpenChange={() => setMenuOpen(false)}
              placement="bottom left"
              {...menuPosition}
            >
              <BudgetMenu
                {...actions}
                onCopyUntilYearEnd={onCopyUntilYearEnd}
              />
            </Popover>
          </View>
        )}
        <TrackingSheetCell
          name="budgeted"
          width="flex"
          textAlign="right"
          style={{ fontWeight: 600, ...styles.tnum }}
          valueProps={{
            binding: trackingBudget.groupBudgeted(id),
            type: 'financial',
          }}
        />
      </View>
      <TrackingSheetCell
        name="spent"
        width="flex"
        textAlign="right"
        style={{ fontWeight: 600, ...styles.tnum }}
        valueProps={{
          binding: trackingBudget.groupSumAmount(id),
          type: 'financial',
        }}
      />
      {!group.is_income && (
        <TrackingSheetCell
          name="balance"
          width="flex"
          textAlign="right"
          style={{
            fontWeight: 600,
            paddingRight: styles.monthRightPadding,
            ...styles.tnum,
          }}
          valueProps={{
            binding: trackingBudget.groupBalance(id),
            type: 'financial',
          }}
        />
      )}
    </View>
  );
});

export const CategoryMonth = memo(function CategoryMonth({
  month,
  category,
  line,
  showTotal,
  editing,
  onEdit,
  onBudgetAction,
  onShowActivity,
}: CategoryMonthProps) {
  const format = useFormat();

  const budgetMenuTriggerRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [budgetPosition, setBudgetPosition] = useState({
    crossOffset: 0,
    offset: 0,
  });
  const resetBudgetPosition = (crossOffset = 0, offset = 0) =>
    setBudgetPosition({ crossOffset, offset });

  const handleBudgetContextMenu = (e: MouseEvent) => {
    // The menu is portalled but React events still bubble through it, so
    // leave right-clicks inside the open menu to the native context menu
    if (!(e.target instanceof Node) || !e.currentTarget.contains(e.target)) {
      return;
    }
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setBudgetPosition({
      crossOffset: e.clientX - rect.left,
      offset: e.clientY - rect.bottom,
    });
    setMenuOpen(true);
  };

  const balanceMenuTriggerRef = useRef(null);
  const [balanceMenuOpen, setBalanceMenuOpen] = useState(false);
  const [balancePosition, setBalancePosition] = useState({
    crossOffset: 0,
    offset: 0,
  });
  const resetBalancePosition = (crossOffset = 0, offset = 0) =>
    setBalancePosition({ crossOffset, offset });

  const onMenuAction = (...args: Parameters<typeof onBudgetAction>) => {
    onBudgetAction(...args);
    setBalanceMenuOpen(false);
    setMenuOpen(false);
  };

  const { showUndoNotification } = useUndo();

  const navigate = useNavigate();

  const { schedule, scheduleStatus, isScheduleRecurring, description } =
    useCategoryScheduleGoalTemplateIndicator({
      category,
      month,
    });

  // A currency line of the category is budgeted in its own currency
  const lineId = line?.id ?? category.id;
  const lineCurrencyCode =
    line && line.id !== category.id ? line.currencyCode : undefined;
  const isCurrencyLine = lineCurrencyCode != null;
  const formatLineAmount = lineCurrencyCode
    ? (value: unknown) =>
        format(value, 'financial', { currencyCode: lineCurrencyCode })
    : undefined;

  const showScheduleIndicator = !isCurrencyLine && schedule && scheduleStatus;

  const isGoalTemplatesEnabled = useFeatureFlag('goalTemplatesEnabled');
  const goal = useTrackingSheetValue(trackingBudget.catGoal(category.id));
  // Income rows without a goal keep their plain received amount; currency
  // lines have no goals
  const showsIncomeGoal =
    !isCurrencyLine &&
    category.is_income &&
    isGoalTemplatesEnabled &&
    goal != null;

  // Income categories have no balance column
  const columns = category.is_income
    ? (['budgeted', 'spent'] as const)
    : (['budgeted', 'spent', 'balance'] as const);

  if (showTotal) {
    return (
      <CategoryTotalMonth
        categoryId={category.id}
        month={month}
        columns={columns}
        bindings={{
          budgeted: trackingBudget.catBudgetedTotal(category.id),
          spent: trackingBudget.catSumAmountTotal(category.id),
          balance: trackingBudget.catBalanceTotal(category.id),
        }}
        onShowActivity={() => onShowActivity(category.id, month)}
      />
    );
  }
  if (line?.startMonth && month < line.startMonth) {
    return (
      <CategoryTotalMonth
        categoryId={category.id}
        month={month}
        columns={columns}
      />
    );
  }

  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        backgroundColor: monthUtils.isCurrentMonth(month)
          ? theme.budgetCurrentMonth
          : theme.budgetOtherMonth,
        '& .hover-visible': {
          opacity: 0,
          transition: 'opacity .25s',
        },
        '&:hover .hover-visible, & .force-visible .hover-visible': {
          opacity: 1,
        },
        '& .hover-expand': {
          maxWidth: 0,
          overflow: 'hidden',
          transition: 'max-width 0s .25s',
        },
        '&:hover .hover-expand, & .hover-expand.force-visible': {
          maxWidth: '300px',
          overflow: 'visible',
          transition: 'max-width 0s linear 0s',
        },
      }}
    >
      <View
        ref={budgetMenuTriggerRef}
        style={{
          flex: 1,
          flexDirection: 'row',
        }}
        onContextMenu={e => {
          if (editing) return;
          handleBudgetContextMenu(e);
        }}
      >
        {!editing && (
          <>
            <View
              style={{
                paddingLeft: 3,
                alignItems: 'center',
                justifyContent: 'center',
                borderTopWidth: 1,
                borderBottomWidth: 1,
                borderColor: theme.tableBorder,
              }}
            >
              {!isCurrencyLine && (
                <NotesButton
                  id={`${category.id}-${month}`}
                  defaultColor={theme.pageTextLight}
                />
              )}
            </View>
            <View
              className={`hover-expand ${menuOpen ? 'force-visible' : ''}`}
              style={{
                flexDirection: 'row',
                flexShrink: 0,
                paddingLeft: 3,
                alignItems: 'center',
                justifyContent: 'center',
                borderTopWidth: 1,
                borderBottomWidth: 1,
                borderColor: theme.tableBorder,
              }}
            >
              <Button
                variant="bare"
                onPress={() => {
                  resetBudgetPosition(2, -4);
                  setMenuOpen(true);
                }}
                style={{
                  padding: 3,
                }}
              >
                <SvgCheveronDown
                  width={14}
                  height={14}
                  className="hover-visible"
                />
              </Button>

              <Popover
                triggerRef={budgetMenuTriggerRef}
                placement="bottom start"
                isOpen={menuOpen}
                onOpenChange={() => setMenuOpen(false)}
                isNonModal
                {...budgetPosition}
              >
                <BudgetMenu
                  onCopyLastMonthAverage={() => {
                    onMenuAction(month, 'copy-single-last', {
                      category: lineId,
                    });
                    showUndoNotification({
                      message: t(`Budget set to last month's budget.`),
                    });
                  }}
                  onSetMonthsAverage={numberOfMonths => {
                    if (
                      numberOfMonths !== 3 &&
                      numberOfMonths !== 6 &&
                      numberOfMonths !== 12
                    ) {
                      return;
                    }

                    onMenuAction(month, `set-single-${numberOfMonths}-avg`, {
                      category: lineId,
                    });
                    showUndoNotification({
                      message: t(
                        'Budget set to {{numberOfMonths}}-month average.',
                        { numberOfMonths },
                      ),
                    });
                  }}
                  onApplyBudgetTemplate={
                    isCurrencyLine
                      ? undefined
                      : () => {
                          onMenuAction(
                            month,
                            'apply-single-category-template',
                            {
                              category: category.id,
                            },
                          );
                          showUndoNotification({
                            message: t(`Budget template applied.`),
                          });
                        }
                  }
                  onCopyUntilYearEnd={() => {
                    onMenuAction(month, 'copy-until-year-end', {
                      category: lineId,
                    });
                    showUndoNotification({
                      message: t(`Budget copied until year end.`),
                    });
                  }}
                />
              </Popover>
            </View>
          </>
        )}
        <TrackingSheetCell
          name="budget"
          exposed={editing}
          formatter={formatLineAmount}
          focused={editing}
          width="flex"
          onExpose={() => onEdit(lineId, month)}
          style={{ ...(editing && { zIndex: 100 }), ...styles.tnum }}
          textAlign="right"
          valueStyle={{
            cursor: 'default',
            margin: 1,
            padding: '0 4px',
            borderRadius: 4,
            ':hover': {
              boxShadow: 'inset 0 0 0 1px ' + theme.pageTextSubdued,
              backgroundColor: theme.budgetCurrentMonth,
            },
          }}
          valueProps={{
            binding: trackingBudget.catBudgeted(lineId),
            type: 'financial',
            getValueStyle: makeAmountGrey,
            formatExpr: value =>
              format.forEdit(value, { currencyCode: lineCurrencyCode }),
            unformatExpr: format.fromEdit,
          }}
          inputProps={{
            onBlur: () => {
              onEdit(null);
            },
            style: {
              backgroundColor: theme.budgetCurrentMonth,
            },
          }}
          onSave={(parsedIntegerAmount: number | null) => {
            onBudgetAction(month, 'budget-amount', {
              category: lineId,
              amount: parsedIntegerAmount ?? 0,
            });
          }}
        />
      </View>
      <Field name="spent" width="flex" style={{ textAlign: 'right' }}>
        <View
          data-testid="category-month-spent"
          onClick={() => onShowActivity(category.id, month)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: showScheduleIndicator
              ? 'space-between'
              : 'flex-end',
            gap: 2,
          }}
        >
          {!isCurrencyLine && (
            <ConvertedSpendingHint category={category} month={month} />
          )}
          {showScheduleIndicator && (
            <View title={description}>
              <Button
                variant="bare"
                style={{
                  color:
                    scheduleStatus === 'missed'
                      ? theme.budgetNumberNegative
                      : scheduleStatus === 'due'
                        ? theme.templateNumberUnderFunded
                        : theme.upcomingText,
                }}
                onPress={() =>
                  schedule._account
                    ? navigate(`/accounts/${schedule._account}`)
                    : navigate('/accounts')
                }
              >
                {isScheduleRecurring ? (
                  <SvgArrowsSynchronize style={{ width: 12, height: 12 }} />
                ) : (
                  <SvgCalendar3 style={{ width: 12, height: 12 }} />
                )}
              </Button>
            </View>
          )}
          {showsIncomeGoal ? (
            // Shows the income goal on the amount received. The wrapper keeps
            // the goal ring beside the amount, after any schedule indicator
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <BalanceWithCarryover
                isIncome
                carryover={trackingBudget.catCarryover(category.id)}
                balance={trackingBudget.catSumAmount(category.id)}
                goal={trackingBudget.catGoal(category.id)}
                budgeted={trackingBudget.catBudgeted(category.id)}
                longGoal={trackingBudget.catLongGoal(category.id)}
              />
            </View>
          ) : (
            <TrackingCellValue
              binding={trackingBudget.catSumAmount(lineId)}
              type="financial"
            >
              {props => (
                <CellValueText
                  {...props}
                  formatter={formatLineAmount}
                  className={css({
                    cursor: 'pointer',
                    ':hover': {
                      textDecoration: 'underline',
                    },
                    ...makeAmountGrey(props.value),
                  })}
                />
              )}
            </TrackingCellValue>
          )}
        </View>
      </Field>

      {!category.is_income && (
        <Field
          ref={balanceMenuTriggerRef}
          name="balance"
          width="flex"
          style={{ paddingRight: styles.monthRightPadding, textAlign: 'right' }}
        >
          <Button
            variant="bare"
            onPress={() => {
              resetBalancePosition(-6, -4);
              setBalanceMenuOpen(true);
            }}
            onContextMenu={e => {
              e.preventDefault();
              // Aligned to the right, so offset from the right edge
              const rect = e.currentTarget.getBoundingClientRect();
              resetBalancePosition(
                e.clientX - rect.right + 200 - 8,
                e.clientY - rect.bottom - 8,
              );
              setBalanceMenuOpen(true);
            }}
            style={{
              justifyContent: 'flex-end',
              background: 'transparent',
              width: '100%',
              padding: 0,
            }}
          >
            <BalanceWithCarryover
              formatter={formatLineAmount}
              isDisabled={category.is_income}
              carryover={trackingBudget.catCarryover(lineId)}
              balance={trackingBudget.catBalance(lineId)}
              goal={trackingBudget.catGoal(lineId)}
              budgeted={trackingBudget.catBudgeted(lineId)}
              longGoal={trackingBudget.catLongGoal(lineId)}
            />
          </Button>

          <Popover
            triggerRef={balanceMenuTriggerRef}
            placement="bottom end"
            isOpen={balanceMenuOpen}
            onOpenChange={() => setBalanceMenuOpen(false)}
            style={{ margin: 1, minWidth: 190 }}
            isNonModal
            {...balancePosition}
          >
            <BalanceMenu
              categoryId={lineId}
              header={
                <GoalStatus
                  balance={trackingBudget.catBalance(lineId)}
                  goal={trackingBudget.catGoal(lineId)}
                  budgeted={trackingBudget.catBudgeted(lineId)}
                  longGoal={trackingBudget.catLongGoal(lineId)}
                  style={{
                    padding: 10,
                    borderBottom: '1px solid ' + theme.menuBorder,
                  }}
                />
              }
              onCarryover={carryover => {
                onMenuAction(month, 'carryover', {
                  category: lineId,
                  flag: carryover,
                });
              }}
            />
          </Popover>
        </Field>
      )}
    </View>
  );
});

export { BudgetSummary } from './budgetsummary/BudgetSummary';

export const ExpenseGroupMonth = GroupMonth;
export const ExpenseCategoryMonth = CategoryMonth;

export const IncomeGroupMonth = GroupMonth;
export const IncomeCategoryMonth = CategoryMonth;
