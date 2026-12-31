import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { addMonths, sheetForMonth } from '@actual-app/core/shared/months';
import { q } from '@actual-app/core/shared/query';
import type {
  CategoryEntity,
  CategoryGroupEntity,
} from '@actual-app/core/types/models';

import type { DropPosition } from '#components/sort';
import { useBudgetShortcuts } from '#hooks/useBudgetShortcuts';
import { SchedulesProvider } from '#hooks/useCachedSchedules';
import { useCategories } from '#hooks/useCategories';
import { useGlobalPref } from '#hooks/useGlobalPref';
import { useLocalPref } from '#hooks/useLocalPref';
import { useSpreadsheet } from '#hooks/useSpreadsheet';
import { envelopeBudget, trackingBudget } from '#spreadsheet/bindings';

import { BudgetCategories } from './BudgetCategories';
import { BudgetSummaries } from './BudgetSummaries';
import { BudgetTotals } from './BudgetTotals';
import { MonthsProvider } from './MonthsContext';
import type { MonthBounds } from './MonthsContext';
import {
  findSortDown,
  findSortUp,
  getScrollbarWidth,
  separateGroups,
} from './util';

type BudgetTableProps = {
  type: string;
  prewarmStartMonth: string;
  startMonth: string;
  numMonths: number;
  monthBounds: MonthBounds;
  onScrollMonth: (month: string) => void;
  onSaveCategory: (category: CategoryEntity) => void;
  onDeleteCategory: (id: CategoryEntity['id']) => void;
  onSaveGroup: (group: CategoryGroupEntity) => void;
  onDeleteGroup: (id: CategoryGroupEntity['id']) => void;
  onApplyBudgetTemplatesInGroup: (
    categoryIds: Array<CategoryEntity['id']>,
  ) => void;
  onSortCategories?: (
    groupId: CategoryGroupEntity['id'],
    direction: 'asc' | 'desc',
  ) => void;
  onReorderCategory: (params: {
    id: CategoryEntity['id'];
    groupId: CategoryGroupEntity['id'];
    targetId: CategoryEntity['id'] | null;
  }) => void;
  onReorderGroup: (params: {
    id: CategoryGroupEntity['id'];
    targetId: CategoryEntity['id'] | null;
  }) => void;
  onShowActivity: (id: CategoryEntity['id'], month?: string) => void;
  onBudgetAction: (
    month: string,
    type: string,
    args: unknown,
    undoMessage?: string,
  ) => Promise<boolean> | void;
};

export function BudgetTable(props: BudgetTableProps) {
  const {
    type,
    prewarmStartMonth,
    startMonth,
    numMonths,
    monthBounds,
    onScrollMonth,
    onSaveCategory,
    onDeleteCategory,
    onSaveGroup,
    onDeleteGroup,
    onApplyBudgetTemplatesInGroup,
    onSortCategories,
    onReorderCategory,
    onReorderGroup,
    onShowActivity,
    onBudgetAction,
  } = props;

  const { data: { grouped: categoryGroups } = { grouped: [] } } =
    useCategories();
  const [collapsedGroupIds = [], setCollapsedGroupIdsPref] =
    useLocalPref('budget.collapsed');
  const [showHiddenCategories, setShowHiddenCategoriesPef] = useLocalPref(
    'budget.showHiddenCategories',
  );
  const [categoryExpandedStatePref] = useGlobalPref('categoryExpandedState');
  const categoryExpandedState = categoryExpandedStatePref ?? 0;
  const [editing, setEditing] = useState<{ id: string; cell: string } | null>(
    null,
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  const { shortcuts, enabled } = useBudgetShortcuts();
  const spreadsheet = useSpreadsheet();
  const pendingCell = useRef<typeof editing>(null);
  const amountSave = useRef<Promise<boolean> | null>(null);
  const pendingMove = useRef<{
    input: HTMLInputElement;
    canceled: boolean;
  } | null>(null);
  const editedInput = useRef<HTMLInputElement | null>(null);

  // SheetCell closes an open editor when the new month's initial value arrives.
  useLayoutEffect(() => {
    const target = pendingCell.current;
    pendingMove.current = null;
    if (!target) {
      return;
    }
    if (
      target.cell < startMonth ||
      target.cell > addMonths(startMonth, numMonths - 1)
    ) {
      pendingCell.current = null;
      return;
    }
    const grid = scrollContainerRef.current;
    grid?.focus({ preventScroll: true });
    const budget = type === 'tracking' ? trackingBudget : envelopeBudget;
    void spreadsheet
      .waitForBoundCell(
        sheetForMonth(target.cell),
        budget.catBudgeted(target.id),
      )
      .then(ready => {
        if (pendingCell.current !== target) {
          return;
        }
        pendingCell.current = null;
        if (ready && document.activeElement === grid) {
          setEditing(target);
        }
      });
    return () => {
      if (pendingCell.current === target) {
        pendingCell.current = null;
      }
    };
  }, [startMonth, numMonths, spreadsheet, type]);

  useLayoutEffect(() => {
    const savedScrollPosition = sessionStorage.getItem(
      'budget-scroll-position',
    );
    if (savedScrollPosition != null && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = Number(savedScrollPosition);
      sessionStorage.removeItem('budget-scroll-position');
    }
  }, []);

  const onEditMonth = (id: string, month: string) => {
    if (id) {
      pendingCell.current = null;
      pendingMove.current = null;
    }
    setEditing(id ? { id, cell: month } : null);
  };

  const onEditName = (id: string) => {
    pendingCell.current = null;
    pendingMove.current = null;
    setEditing(id ? { id, cell: 'name' } : null);
  };

  const _onReorderCategory = (
    id: string,
    dropPos: DropPosition | null,
    targetId: string,
  ) => {
    const isGroup = !!categoryGroups.find(g => g.id === targetId);

    if (isGroup) {
      const { targetId: groupId } = findSortUp(
        categoryGroups,
        dropPos,
        targetId,
      );
      const group = categoryGroups.find(g => g.id === groupId);

      if (group) {
        const { categories = [] } = group;
        onReorderCategory({
          id,
          groupId: group.id,
          targetId:
            categories.length === 0 || dropPos === 'top'
              ? null
              : categories[0].id,
        });
      }
    } else {
      const group = categoryGroups.find(({ categories = [] }) =>
        categories.some(cat => cat.id === targetId),
      );

      if (group) {
        onReorderCategory({
          id,
          groupId: group.id,
          ...findSortDown(group.categories || [], dropPos, targetId),
        });
      }
    }
  };

  const _onReorderGroup = (
    id: string,
    dropPos: DropPosition | null,
    targetId: string,
  ) => {
    const [expenseGroups] = separateGroups(categoryGroups); // exclude Income group from sortable groups to fix off-by-one error
    onReorderGroup({
      id,
      ...findSortDown(expenseGroups, dropPos, targetId),
    });
  };

  const moveVertically = (dir: 1 | -1) => {
    const skipHidden =
      shortcuts.arrowKeys && editing?.cell !== 'name' && !showHiddenCategories;
    const flattened = categoryGroups.reduce(
      (all, group) => {
        if (skipHidden && group.hidden) {
          return all;
        }
        if (collapsedGroupIds.includes(group.id)) {
          return all.concat({ id: group.id, isGroup: true });
        }
        return all.concat([
          { id: group.id, isGroup: true },
          ...(group.categories ?? []).filter(cat => !skipHidden || !cat.hidden),
        ]);
      },
      [] as Array<
        { id: CategoryGroupEntity['id']; isGroup: boolean } | CategoryEntity
      >,
    );

    const index = flattened.findIndex(item => item.id === editing?.id);
    for (let i = index + dir; i >= 0 && i < flattened.length; i += dir) {
      const next = flattened[i];
      if ('isGroup' in next) {
        continue;
      }
      if (type === 'tracking' || !next.is_income) {
        onEditMonth(next.id, editing?.cell ?? startMonth);
      }
      break;
    }
  };

  async function moveHorizontally(dir: 1 | -1, input: HTMLInputElement) {
    if (!editing) {
      return;
    }
    const cell = addMonths(editing.cell, dir);
    if (cell < monthBounds.start || cell > monthBounds.end) {
      return;
    }
    // InputValue submits on keydown before the event bubbles to the table.
    const save = amountSave.current;
    if (save) {
      const move = { input, canceled: false };
      pendingMove.current = move;
      input.readOnly = true;
      const saved = await save;
      input.readOnly = false;
      if (pendingMove.current !== move || !scrollContainerRef.current) {
        return;
      }
      pendingMove.current = null;
      if (!saved || move.canceled) {
        return;
      }
    }
    if (cell < startMonth || cell > addMonths(startMonth, numMonths - 1)) {
      pendingCell.current = { id: editing.id, cell };
      setEditing(null);
      onScrollMonth(addMonths(startMonth, dir));
    } else {
      onEditMonth(editing.id, cell);
    }
  }

  function onKeyDownCapture(e: KeyboardEvent) {
    const input = e.target;
    amountSave.current = null;
    const move = pendingMove.current;
    if (move?.input === input) {
      if (e.key === 'Escape') {
        // Escape can cancel navigation, but the save is already in flight.
        move.canceled = true;
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (
      !shortcuts.arrowKeys ||
      !editing ||
      editing.cell === 'name' ||
      !(input instanceof HTMLInputElement) ||
      e.nativeEvent.isComposing ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey
    ) {
      return;
    }
    if (e.key === 'F2') {
      e.preventDefault();
      input.setSelectionRange(input.value.length, input.value.length);
      return;
    }
    // Selecting all of a draft still belongs to the text editor.
    if (
      editedInput.current === input ||
      input.selectionStart !== 0 ||
      input.selectionEnd !== input.value.length
    ) {
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setEditing(null);
      scrollContainerRef.current?.focus();
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      void moveHorizontally(e.key === 'ArrowLeft' ? -1 : 1, input);
    } else {
      moveVertically(e.key === 'ArrowUp' ? -1 : 1);
    }
  }

  function onKeyUpCapture(e: KeyboardEvent) {
    const input = e.target;
    if (
      editing &&
      editing.cell !== 'name' &&
      input instanceof HTMLInputElement &&
      e.key === 'Escape'
    ) {
      // InputValue restores the original amount on keyup.
      editedInput.current = null;
      requestAnimationFrame(() => {
        if (document.activeElement === input) {
          input.select();
        }
      });
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!editing) {
      return null;
    }

    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const action = editing.cell === 'name' ? 'category' : shortcuts[e.key];
      if (action === 'finish') {
        setEditing(null);
      } else if (action === 'month' && e.target instanceof HTMLInputElement) {
        void moveHorizontally(e.shiftKey ? -1 : 1, e.target);
      } else {
        moveVertically(e.shiftKey ? -1 : 1);
      }
    }
  };

  const onCollapse = (collapsedIds: string[]) => {
    setCollapsedGroupIdsPref(collapsedIds);
  };

  const onToggleHiddenCategories = () => {
    setShowHiddenCategoriesPef(!showHiddenCategories);
  };

  const toggleHiddenCategories = () => {
    onToggleHiddenCategories();
  };

  const expandAllCategories = () => {
    onCollapse([]);
  };

  const collapseAllCategories = () => {
    onCollapse(categoryGroups.map(g => g.id));
  };

  const _onShowActivity = (id: string, month?: string) => {
    if (scrollContainerRef.current) {
      sessionStorage.setItem(
        'budget-scroll-position',
        String(scrollContainerRef.current.scrollTop),
      );
    }
    onShowActivity(id, month);
  };

  const schedulesQuery = useMemo(() => q('schedules').select('*'), []);

  return (
    <View
      data-testid="budget-table"
      style={{
        flex: 1,
        ...(styles.lightScrollbar && {
          '& ::-webkit-scrollbar': {
            backgroundColor: 'transparent',
          },
          '& ::-webkit-scrollbar-thumb:vertical': {
            // oxlint-disable-next-line actual/theme-token-roles
            backgroundColor: theme.pageTextSubdued,
            // changed from tableHeaderBackground. pageTextSubdued is always visible on pageBackground
          },
        }),
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          overflow: 'hidden',
          flexShrink: 0,
          // This is necessary to align with the table because the
          // table has this padding to allow the shadow to show
          paddingLeft: 5,
          paddingRight: 5 + getScrollbarWidth(),
        }}
      >
        <View style={{ width: 200 + 100 * categoryExpandedState }} />
        <MonthsProvider
          startMonth={prewarmStartMonth}
          numMonths={numMonths}
          monthBounds={monthBounds}
          type={type}
        >
          <BudgetSummaries />
        </MonthsProvider>
      </View>

      <MonthsProvider
        startMonth={startMonth}
        numMonths={numMonths}
        monthBounds={monthBounds}
        type={type}
      >
        <BudgetTotals
          toggleHiddenCategories={toggleHiddenCategories}
          expandAllCategories={expandAllCategories}
          collapseAllCategories={collapseAllCategories}
        />
        <View
          ref={scrollContainerRef}
          data-testid="budget-table-scroll-container"
          tabIndex={enabled ? (shortcuts.arrowKeys ? 0 : -1) : undefined}
          onBlur={e => {
            if (e.target === e.currentTarget) {
              pendingCell.current = null;
            }
            if (e.target === pendingMove.current?.input) {
              pendingMove.current = null;
            }
          }}
          aria-label={
            shortcuts.arrowKeys
              ? t('Budget amounts. Press Enter to select the first amount.')
              : undefined
          }
          onKeyDown={e => {
            if (pendingCell.current && e.target === e.currentTarget) {
              if (e.key === 'Tab' || e.key === 'Enter') {
                e.preventDefault();
              } else if (e.key === 'Escape') {
                pendingCell.current = null;
              }
              return;
            }
            if (
              shortcuts.arrowKeys &&
              e.target === e.currentTarget &&
              e.key === 'Enter'
            ) {
              e.preventDefault();
              moveVertically(1);
            }
          }}
          style={{
            overflowY: 'scroll',
            overflowAnchor: 'none',
            flex: 1,
            paddingLeft: 5,
            paddingRight: 5,
          }}
        >
          <View
            style={{
              flexShrink: 0,
            }}
            onKeyDown={onKeyDown}
            onInputCapture={e => {
              if (shortcuts.arrowKeys && e.target instanceof HTMLInputElement) {
                editedInput.current = e.target;
              }
            }}
            onKeyDownCapture={enabled ? onKeyDownCapture : undefined}
            onKeyUpCapture={shortcuts.arrowKeys ? onKeyUpCapture : undefined}
          >
            <SchedulesProvider query={schedulesQuery}>
              <BudgetCategories
                categoryGroups={categoryGroups}
                editingCell={editing}
                onEditMonth={onEditMonth}
                onEditName={onEditName}
                onSaveCategory={onSaveCategory}
                onSaveGroup={onSaveGroup}
                onDeleteCategory={onDeleteCategory}
                onDeleteGroup={onDeleteGroup}
                onReorderCategory={_onReorderCategory}
                onReorderGroup={_onReorderGroup}
                onBudgetAction={(month, action, args, undoMessage?: string) => {
                  const result = onBudgetAction(
                    month,
                    action,
                    args,
                    undoMessage,
                  );
                  if (action === 'budget-amount' && result) {
                    amountSave.current = result;
                  }
                }}
                onShowActivity={_onShowActivity}
                onApplyBudgetTemplatesInGroup={onApplyBudgetTemplatesInGroup}
                onSortCategories={onSortCategories}
              />
            </SchedulesProvider>
          </View>
        </View>
      </MonthsProvider>
    </View>
  );
}

BudgetTable.displayName = 'BudgetTable';
