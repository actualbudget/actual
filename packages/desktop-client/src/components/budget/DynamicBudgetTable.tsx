// @ts-strict-ignore
import type { ComponentProps } from 'react';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useHotkeys } from 'react-hotkeys-hook';

import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';

import { FeatureErrorFallback } from '#components/FeatureErrorFallback';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useGlobalPref } from '#hooks/useGlobalPref';
import { useTrackingSpendingOnly } from '#hooks/useTrackingSpendingOnly';

import { useBudgetMonthCount } from './BudgetMonthCountContext';
import { BudgetPageHeader } from './BudgetPageHeader';
import { BudgetTable } from './BudgetTable';
import { clampMonth } from './MonthsContext';

// Widest a month column gets. A spending-only tracking budget shows one
// amount per row instead of three, so its months can be much narrower.
const MONTH_WIDTH = 500;
const SPENDING_ONLY_MONTH_WIDTH = 300;

function getNumPossibleMonths(
  width: number,
  categoryWidth: number,
  monthWidth: number,
) {
  // The thresholds below are for MONTH_WIDTH; scale narrower months to them.
  const estimatedTableWidth =
    (width - categoryWidth) * (MONTH_WIDTH / monthWidth);

  if (estimatedTableWidth < 500) {
    return 1;
  } else if (estimatedTableWidth < 750) {
    return 2;
  } else if (estimatedTableWidth < 1000) {
    return 3;
  } else if (estimatedTableWidth < 1250) {
    return 4;
  } else if (estimatedTableWidth < 1500) {
    return 5;
  }

  return 6;
}

type DynamicBudgetTableProps = {
  width: number;
  height: number;
} & AutoSizingBudgetTableProps;

const DynamicBudgetTable = ({
  type,
  width,
  height,
  prewarmStartMonth,
  startMonth,
  maxMonths = 3,
  monthBounds,
  onMonthSelect,
  onBudgetAction,
  ...props
}: DynamicBudgetTableProps) => {
  const { setDisplayMax } = useBudgetMonthCount();
  const [categoryExpandedStatePref] = useGlobalPref('categoryExpandedState');
  const isGoalTemplatesEnabled = useFeatureFlag('goalTemplatesEnabled');
  const categoryExpandedState = categoryExpandedStatePref ?? 0;
  const spendingOnly = useTrackingSpendingOnly();
  const monthWidth = spendingOnly ? SPENDING_ONLY_MONTH_WIDTH : MONTH_WIDTH;
  const categoryWidth = 200 + 100 * categoryExpandedState;

  const numPossible = getNumPossibleMonths(width, categoryWidth, monthWidth);
  const numMonths = Math.min(numPossible, maxMonths);
  const maxWidth = categoryWidth + monthWidth * numMonths;

  // Every displayed column must stay inside the bounds, so the first
  // column can go no later than `numMonths - 1` months before the end.
  const latestStartMonth = monthUtils.subMonths(monthBounds.end, numMonths - 1);

  function getValidMonth(month: string) {
    return clampMonth(month, {
      start: monthBounds.start,
      end: latestStartMonth,
    });
  }

  // Keep the last column in range when the bounds change (e.g. switching
  // budget type) or more columns fit on screen.
  useEffect(() => {
    const validMonth = clampMonth(startMonth, {
      start: monthBounds.start,
      end: latestStartMonth,
    });
    if (validMonth !== startMonth) {
      onMonthSelect(validMonth, numMonths);
    }
  }, [
    monthBounds.start,
    latestStartMonth,
    numMonths,
    onMonthSelect,
    startMonth,
  ]);

  useEffect(() => {
    setDisplayMax(numPossible);
  }, [setDisplayMax, numPossible]);

  function _onMonthSelect(month) {
    onMonthSelect(getValidMonth(month), numMonths);
  }

  useHotkeys(
    'left',
    () => {
      _onMonthSelect(monthUtils.prevMonth(startMonth));
    },
    {
      preventDefault: true,
      scopes: ['app'],
    },
    [_onMonthSelect, startMonth],
  );
  useHotkeys(
    'right',
    () => {
      _onMonthSelect(monthUtils.nextMonth(startMonth));
    },
    {
      preventDefault: true,
      scopes: ['app'],
    },
    [_onMonthSelect, startMonth],
  );
  useHotkeys(
    '0',
    () => {
      _onMonthSelect(
        monthUtils.subMonths(
          monthUtils.currentMonth(),
          type === 'envelope'
            ? Math.floor((numMonths - 1) / 2)
            : numMonths === 2
              ? 1
              : Math.max(numMonths - 2, 0),
        ),
      );
    },
    {
      preventDefault: true,
      scopes: ['app'],
    },
    [_onMonthSelect, startMonth, numMonths],
  );
  useHotkeys(
    'shift+t',
    () => {
      onBudgetAction(startMonth, 'overwrite-goal-template', null);
    },
    {
      preventDefault: true,
      scopes: ['app'],
      enabled: isGoalTemplatesEnabled,
    },
    [onBudgetAction, startMonth, isGoalTemplatesEnabled],
  );

  return (
    <View
      style={{
        width,
        height,
        alignItems: 'center',
        opacity: width <= 0 || height <= 0 ? 0 : 1,
      }}
    >
      <View style={{ width: '100%', maxWidth }}>
        <ErrorBoundary FallbackComponent={FeatureErrorFallback}>
          <BudgetPageHeader
            startMonth={prewarmStartMonth}
            numMonths={numMonths}
            monthBounds={monthBounds}
            onMonthSelect={_onMonthSelect}
          />
          <BudgetTable
            type={type}
            prewarmStartMonth={prewarmStartMonth}
            startMonth={startMonth}
            numMonths={numMonths}
            monthBounds={monthBounds}
            onBudgetAction={onBudgetAction}
            {...props}
          />
        </ErrorBoundary>
      </View>
    </View>
  );
};

DynamicBudgetTable.displayName = 'DynamicBudgetTable';

type AutoSizingBudgetTableProps = Omit<
  ComponentProps<typeof BudgetTable>,
  'numMonths'
> & {
  maxMonths: number;
  onMonthSelect: (month: string, numMonths: number) => void;
};

export const AutoSizingBudgetTable = (props: AutoSizingBudgetTableProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  // Measure before the first paint (AutoSizer measures after it)
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) {
      return;
    }

    function measure() {
      const { width, height } = parent.getBoundingClientRect();
      setSize(prev =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  return (
    // Zero-size wrapper so the table doesn't affect the measured parent
    <div ref={ref} style={{ width: 0, height: 0, overflow: 'visible' }}>
      {size.width > 0 && size.height > 0 && (
        <DynamicBudgetTable
          width={size.width}
          height={size.height}
          {...props}
        />
      )}
    </div>
  );
};

AutoSizingBudgetTable.displayName = 'AutoSizingBudgetTable';
