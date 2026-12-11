import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Menu } from '@actual-app/components/menu';
import { ModeButton } from '@actual-app/components/mode-button';
import { Popover } from '@actual-app/components/popover';
import { Select } from '@actual-app/components/select';
import type { SelectOption } from '@actual-app/components/select';
import { SpaceBetween } from '@actual-app/components/space-between';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  CategoryEntity,
  CategoryGroupEntity,
  CustomReportEntity,
  CustomReportTagScope,
  sortByOpType,
  TagEntity,
  TimeFrame,
  TransactionEntity,
} from '@actual-app/core/types/models';
import type { SyncedPrefs } from '@actual-app/core/types/prefs';

import { Information } from '#components/alerts';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLocale } from '#hooks/useLocale';

import { CategorySelector } from './CategorySelector';
import { DayMonthSelect } from './DayMonthSelect';
import { defaultsList, disabledList } from './disabledList';
import { getLiveRange } from './getLiveRange';
import { getIntervalFormat, ReportOptions } from './ReportOptions';
import type { dateRangeProps } from './ReportOptions';
import { validateEnd, validateStart } from './reportRanges';
import { setSessionReport } from './setSessionReport';
import { TagScopeSelector } from './TagScopeSelector';

type ReportSidebarProps = {
  customReportItems: CustomReportEntity;
  selectedCategories: CategoryEntity[];
  categories: { list: CategoryEntity[]; grouped: CategoryGroupEntity[] };
  tags: TagEntity[];
  dateRangeLine: number;
  allIntervals: { name: string; pretty: string }[];
  setDateRange: (value: CustomReportEntity['dateRange']) => void;
  setGraphType: (value: CustomReportEntity['graphType']) => void;
  setGroupBy: (value: CustomReportEntity['groupBy']) => void;
  setTagScope: (value: CustomReportTagScope) => void;
  setInterval: (value: CustomReportEntity['interval']) => void;
  setBalanceType: (value: CustomReportEntity['balanceType']) => void;
  setSortBy: (value: CustomReportEntity['sortBy']) => void;
  setMode: (value: CustomReportEntity['mode']) => void;
  setIsDateStatic: (value: CustomReportEntity['isDateStatic']) => void;
  setShowEmpty: (value: CustomReportEntity['showEmpty']) => void;
  setShowOffBudget: (value: CustomReportEntity['showOffBudget']) => void;
  setShowHiddenCategories: (
    value: CustomReportEntity['showHiddenCategories'],
  ) => void;
  setShowUncategorized: (
    value: CustomReportEntity['showUncategorized'],
  ) => void;
  setTrimIntervals: (value: CustomReportEntity['trimIntervals']) => void;
  setShowTrendLines: (value: CustomReportEntity['showTrendLines']) => void;
  setIncludeCurrentInterval: (
    value: CustomReportEntity['includeCurrentInterval'],
  ) => void;
  setSelectedCategories: (value: CategoryEntity[]) => void;
  onChangeDates: (
    dateStart: string,
    dateEnd: string,
    mode: TimeFrame['mode'],
  ) => void;
  onReportChange: ({ type }: { type: 'modify' }) => void;
  disabledItems: (type: string) => string[];
  defaultItems: (item: string) => void;
  defaultModeItems: (graph: string, item: string) => void;
  earliestTransaction: TransactionEntity['date'];
  latestTransaction: TransactionEntity['date'];
  firstDayOfWeekIdx: SyncedPrefs['firstDayOfWeekIdx'];
  isComplexCategoryCondition?: boolean;
};

export function ReportSidebar({
  customReportItems,
  selectedCategories,
  categories,
  tags,
  dateRangeLine,
  allIntervals,
  setDateRange,
  setGraphType,
  setGroupBy,
  setTagScope,
  setInterval,
  setBalanceType,
  setSortBy,
  setMode,
  setIsDateStatic,
  setShowEmpty,
  setShowOffBudget,
  setShowHiddenCategories,
  setIncludeCurrentInterval,
  setShowUncategorized,
  setTrimIntervals,
  setShowTrendLines,
  setSelectedCategories,
  onChangeDates,
  onReportChange,
  disabledItems,
  defaultItems,
  defaultModeItems,
  earliestTransaction,
  latestTransaction,
  firstDayOfWeekIdx,
  isComplexCategoryCondition = false,
}: ReportSidebarProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';

  // Takes 'MM-dd' values. An end before the start wraps into the next year.
  const onChangeRollingWindow = (
    startDayMonthValue: string,
    endDayMonthValue: string,
  ) => {
    // 29 Feb can't be picked, and would become 1 Mar in a non-leap year
    const startDayMonth = clampLeapDay(startDayMonthValue);
    const endDayMonth = clampLeapDay(endDayMonthValue);
    const year = Number(monthUtils.currentDay().slice(0, 4));
    const endYear = endDayMonth >= startDayMonth ? year : year + 1;
    onChangeDates(
      ...getLiveRange(
        'Rolling window',
        earliestTransaction,
        latestTransaction,
        customReportItems.includeCurrentInterval,
        firstDayOfWeekIdx,
        {
          start: `${year}-${startDayMonth}`,
          end: `${endYear}-${endDayMonth}`,
        },
      ),
    );
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef(null);

  const onSelectRange = (cond: string) => {
    setSessionReport('dateRange', cond);
    onReportChange({ type: 'modify' });
    setDateRange(cond);
    if (cond === 'Rolling window') {
      // Keep only the day and month, so that a multi-year range carried over
      // from another option becomes the window the controls show
      onChangeRollingWindow(
        customReportItems.startDate.slice(5),
        customReportItems.endDate.slice(5),
      );
      return;
    }
    onChangeDates(
      ...getLiveRange(
        cond,
        earliestTransaction,
        latestTransaction,
        customReportItems.includeCurrentInterval,
        firstDayOfWeekIdx,
        {
          start: customReportItems.startDate,
          end: customReportItems.endDate,
        },
      ),
    );
  };

  const [includeCurrentIntervalText, includeCurrentIntervalTooltip] =
    useMemo(() => {
      const rangeType = (
        ReportOptions.dateRangeType.get(customReportItems.dateRange) || ''
      ).toLowerCase();

      let text = t('Include current period');
      let tooltip = t('Include current period in live range');

      if (rangeType === 'month') {
        text = t('Include current Month');
        tooltip = t('Include current Month in live range');
      } else if (rangeType === 'year') {
        text = t('Include current Year');
        tooltip = t('Include current Year in live range');
      }

      return [text, tooltip];
    }, [customReportItems.dateRange, t]);

  const onChangeMode = (cond: string) => {
    setSessionReport('mode', cond);
    onReportChange({ type: 'modify' });
    setMode(cond);
    let graph = '';
    if (cond === 'time') {
      if (customReportItems.graphType === 'BarGraph') {
        setSessionReport('graphType', 'StackedBarGraph');
        setGraphType('StackedBarGraph');
        graph = 'StackedBarGraph';
      }
    } else {
      if (customReportItems.graphType === 'StackedBarGraph') {
        setSessionReport('graphType', 'BarGraph');
        setGraphType('BarGraph');
        graph = 'BarGraph';
      }
    }
    defaultModeItems(graph, cond);
  };

  const onChangeSplit = (cond: string) => {
    setSessionReport('groupBy', cond);
    onReportChange({ type: 'modify' });
    setGroupBy(cond);
    defaultItems(cond);
  };

  const onChangeTagScope = (scope: CustomReportTagScope) => {
    setSessionReport('tagScope', scope);
    onReportChange({ type: 'modify' });
    setTagScope(scope);
  };

  const onChangeBalanceType = (cond: string) => {
    setSessionReport('balanceType', cond);
    onReportChange({ type: 'modify' });
    setBalanceType(cond);

    if (cond === 'Budgeted') {
      // Budgeted does not support Payee, Account, or Tag splits
      if (
        customReportItems.groupBy === 'Payee' ||
        customReportItems.groupBy === 'Account' ||
        customReportItems.groupBy === 'Tag'
      ) {
        setSessionReport('groupBy', 'Category');
        setGroupBy('Category');
        defaultItems('Category');
      }
      // Budgeted only supports Monthly, Quarterly and Yearly intervals
      if (
        customReportItems.interval === 'Daily' ||
        customReportItems.interval === 'Weekly'
      ) {
        setSessionReport('interval', 'Monthly');
        setInterval('Monthly');
        if (
          ReportOptions.dateRange
            .filter(d => !d['Monthly' as keyof dateRangeProps])
            .map(int => int.key)
            .includes(customReportItems.dateRange)
        ) {
          onSelectRange(defaultsList.intervalRange.get('Monthly') || '');
        }
      }
    }
  };

  const onChangeInterval = (cond: string) => {
    setSessionReport('interval', cond);
    setInterval(cond);
    onReportChange({ type: 'modify' });
    const isRangeUnsupported = ReportOptions.dateRange
      .filter(d => !d[cond as keyof dateRangeProps])
      .map(int => int.key)
      .includes(customReportItems.dateRange);

    if (cond === 'Weekly' && customReportItems.isDateStatic) {
      if (isRangeUnsupported) {
        // Keep the live range valid without replacing the static dates.
        const range = defaultsList.intervalRange.get(cond) || '';
        setSessionReport('dateRange', range);
        setDateRange(range);
      }
      // Widen static dates to whole weeks so the range matches the weeks
      // shown in From and To, bounded the same way as picking a To week.
      onChangeDates(
        ...validateEnd(
          earliestTransaction,
          latestTransaction,
          monthUtils.weekFromDate(
            customReportItems.startDate,
            firstDayOfWeekIdx,
          ),
          customReportItems.endDate,
          cond,
          firstDayOfWeekIdx,
        ),
      );
    } else if (isRangeUnsupported) {
      onSelectRange(defaultsList.intervalRange.get(cond) || '');
    }
  };

  const onChangeSortBy = (cond?: sortByOpType) => {
    cond ??= 'desc';
    setSessionReport('sortBy', cond);
    onReportChange({ type: 'modify' });
    setSortBy(cond);
  };

  const rangeOptions = useMemo(() => {
    const options: SelectOption[] = ReportOptions.dateRange
      .filter(f => f[customReportItems.interval as keyof dateRangeProps])
      .map(option => [option.key, option.description]);

    // Append separator if necessary
    if (dateRangeLine > 0) {
      options.splice(dateRangeLine, 0, Menu.line);
    }
    return options;
  }, [customReportItems, dateRangeLine]);

  const disableSort =
    customReportItems.graphType !== 'TableGraph' &&
    (customReportItems.groupBy === 'Interval' ||
      (disabledList?.mode
        ?.find(m => m.description === customReportItems.mode)
        ?.graphs.find(g => g.description === customReportItems.graphType)
        ?.disableSort ??
        false));

  // A weekly end date is the last day of its week, but the options list the
  // first day of each week.
  const endIntervalValue =
    customReportItems.interval === 'Weekly'
      ? monthUtils.weekFromDate(customReportItems.endDate, firstDayOfWeekIdx)
      : customReportItems.endDate;

  const isIncludeCurrentDisabled =
    customReportItems.isDateStatic ||
    Boolean(disabledList.currentInterval.get(customReportItems.dateRange));

  useEffect(() => {
    if (isIncludeCurrentDisabled && customReportItems.includeCurrentInterval) {
      setSessionReport('includeCurrentInterval', false);
      setIncludeCurrentInterval(false);
    }
  }, [
    isIncludeCurrentDisabled,
    customReportItems.includeCurrentInterval,
    setIncludeCurrentInterval,
  ]);

  return (
    <View
      style={{
        minWidth: 225,
        maxWidth: 250,
        paddingTop: 10,
        paddingRight: 10,
        flexShrink: 0,
        overflowY: 'auto',
      }}
    >
      <View style={{ flexShrink: 0 }}>
        <View
          style={{
            flexDirection: 'row',
            marginBottom: 5,
            alignItems: 'center',
          }}
        >
          <Text>
            <strong>
              <Trans>Display</Trans>
            </strong>
          </Text>
        </View>
        <SpaceBetween
          gap={5}
          style={{
            padding: 5,
          }}
        >
          <Text style={{ width: 50, textAlign: 'right' }}>
            <Trans>Mode:</Trans>
          </Text>
          <ModeButton
            selected={customReportItems.mode === 'total'}
            onSelect={() => onChangeMode('total')}
          >
            <Trans>Total</Trans>
          </ModeButton>
          <ModeButton
            selected={customReportItems.mode === 'time'}
            onSelect={() => onChangeMode('time')}
          >
            <Trans>Time</Trans>
          </ModeButton>
        </SpaceBetween>

        <View
          style={{
            flexDirection: 'row',
            padding: 5,
            alignItems: 'center',
          }}
        >
          <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
            <Trans>Split:</Trans>
          </Text>
          <Select
            value={customReportItems.groupBy}
            onChange={e => onChangeSplit(e)}
            options={ReportOptions.groupBy.map(option => [
              option.key,
              option.description,
            ])}
            disabledKeys={
              customReportItems.balanceType === 'Budgeted'
                ? [
                    ...new Set([
                      ...disabledItems('split'),
                      'Payee',
                      'Account',
                      'Tag',
                    ]),
                  ]
                : disabledItems('split')
            }
            style={{ minWidth: 0 }}
          />
          {customReportItems.groupBy === 'Tag' && (
            <View style={{ marginLeft: 5, minWidth: 0 }}>
              <TagScopeSelector
                tags={tags}
                tagScope={customReportItems.tagScope}
                onChange={onChangeTagScope}
              />
            </View>
          )}
        </View>

        <View
          style={{
            flexDirection: 'row',
            padding: 5,
            alignItems: 'center',
          }}
        >
          <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
            <Trans>Type:</Trans>
          </Text>
          <Select
            value={customReportItems.balanceType}
            onChange={e => onChangeBalanceType(e)}
            options={ReportOptions.balanceType.map(option => [
              option.key,
              option.description,
            ])}
            disabledKeys={disabledItems('type')}
          />
        </View>
        <View
          style={{
            flexDirection: 'row',
            padding: 5,
            alignItems: 'center',
          }}
        >
          <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
            <Trans>Interval:</Trans>
          </Text>
          <Select
            value={customReportItems.interval}
            onChange={onChangeInterval}
            options={ReportOptions.interval.map(option => [
              option.key,
              option.description,
            ])}
            disabledKeys={
              customReportItems.balanceType === 'Budgeted'
                ? ['Daily', 'Weekly']
                : []
            }
          />
        </View>

        {!disableSort && (
          <View
            style={{
              flexDirection: 'row',
              padding: 5,
              alignItems: 'center',
            }}
          >
            <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
              <Trans>Sort:</Trans>
            </Text>
            <Select
              value={customReportItems.sortBy}
              onChange={(e?: sortByOpType) => onChangeSortBy(e)}
              options={ReportOptions.sortBy.map(option => [
                option.format,
                option.description,
              ])}
              disabledKeys={disabledItems('sort') as sortByOpType[]}
            />
          </View>
        )}

        <View
          style={{
            flexDirection: 'row',
            padding: 5,
            alignItems: 'center',
          }}
        >
          <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }} />
          <Button
            ref={triggerRef}
            onPress={() => {
              setMenuOpen(true);
            }}
            style={{
              color: 'currentColor',
              padding: '5px 10px',
            }}
          >
            <Trans>Options</Trans>
          </Button>
          <Popover
            triggerRef={triggerRef}
            placement="bottom start"
            isOpen={menuOpen}
            onOpenChange={() => setMenuOpen(false)}
          >
            <Menu
              onMenuSelect={type => {
                onReportChange({ type: 'modify' });

                if (type === 'include-current-interval') {
                  setSessionReport(
                    'includeCurrentInterval',
                    !customReportItems.includeCurrentInterval,
                  );
                  setIncludeCurrentInterval(
                    !customReportItems.includeCurrentInterval,
                  );
                } else if (type === 'show-hidden-categories') {
                  setSessionReport(
                    'showHiddenCategories',
                    !customReportItems.showHiddenCategories,
                  );
                  setShowHiddenCategories(
                    !customReportItems.showHiddenCategories,
                  );
                } else if (type === 'show-off-budget') {
                  setSessionReport(
                    'showOffBudget',
                    !customReportItems.showOffBudget,
                  );
                  setShowOffBudget(!customReportItems.showOffBudget);
                } else if (type === 'show-empty-items') {
                  setSessionReport('showEmpty', !customReportItems.showEmpty);
                  setShowEmpty(!customReportItems.showEmpty);
                } else if (type === 'show-uncategorized') {
                  setSessionReport(
                    'showUncategorized',
                    !customReportItems.showUncategorized,
                  );
                  setShowUncategorized(!customReportItems.showUncategorized);
                } else if (type === 'trim-intervals') {
                  setSessionReport(
                    'trimIntervals',
                    !customReportItems.trimIntervals,
                  );
                  setTrimIntervals(!customReportItems.trimIntervals);
                } else if (type === 'show-trend-lines') {
                  setSessionReport(
                    'showTrendLines',
                    !customReportItems.showTrendLines,
                  );
                  setShowTrendLines(!customReportItems.showTrendLines);
                }
              }}
              items={[
                {
                  name: 'include-current-interval',
                  text: includeCurrentIntervalText,
                  tooltip: includeCurrentIntervalTooltip,
                  toggle: customReportItems.includeCurrentInterval,
                  disabled: isIncludeCurrentDisabled,
                },
                {
                  name: 'show-hidden-categories',
                  text: t('Show hidden categories'),
                  tooltip: t('Show hidden categories'),
                  toggle: customReportItems.showHiddenCategories,
                },
                {
                  name: 'show-empty-items',
                  text: t('Show empty rows'),
                  tooltip: t('Show rows that are zero or blank'),
                  toggle: customReportItems.showEmpty,
                },
                {
                  name: 'show-off-budget',
                  text: t('Show off budget'),
                  tooltip: t('Show off budget accounts'),
                  toggle: customReportItems.showOffBudget,
                },
                {
                  name: 'show-uncategorized',
                  text: t('Show uncategorized'),
                  tooltip: t('Show uncategorized transactions'),
                  toggle: customReportItems.showUncategorized,
                },
                {
                  name: 'trim-intervals',
                  text: t('Trim intervals'),
                  tooltip: t(
                    'Trim empty intervals at the start and end of the report',
                  ),
                  toggle: customReportItems.trimIntervals,
                },
                {
                  name: 'show-trend-lines',
                  text: t('Show trend lines'),
                  tooltip: t('Add a trend line per series (line graphs only)'),
                  toggle: customReportItems.showTrendLines,
                  disabled: customReportItems.graphType !== 'LineGraph',
                },
              ]}
            />
          </Popover>
        </View>
        <View
          style={{
            height: 1,
            backgroundColor: theme.pillBorderDark,
            marginTop: 10,
            flexShrink: 0,
          }}
        />
        <SpaceBetween
          gap={5}
          style={{
            marginTop: 10,
            marginBottom: 5,
          }}
        >
          <Text>
            <strong>
              <Trans>Date filters</Trans>
            </strong>
          </Text>
          <View style={{ flex: 1 }} />
          <ModeButton
            selected={!customReportItems.isDateStatic}
            onSelect={() => {
              setSessionReport('isDateStatic', false);
              setIsDateStatic(false);
              onSelectRange(customReportItems.dateRange);
            }}
          >
            <Trans>Live</Trans>
          </ModeButton>
          <ModeButton
            selected={customReportItems.isDateStatic}
            onSelect={() => {
              setSessionReport('isDateStatic', true);
              setIsDateStatic(true);
              onChangeDates(
                customReportItems.startDate,
                customReportItems.endDate,
                'static',
              );
            }}
          >
            <Trans>Static</Trans>
          </ModeButton>
        </SpaceBetween>
        {!customReportItems.isDateStatic ? (
          <View
            style={{
              flexDirection: 'row',
              padding: 5,
              alignItems: 'center',
            }}
          >
            <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
              <Trans>Range:</Trans>
            </Text>
            <Select
              value={customReportItems.dateRange}
              onChange={onSelectRange}
              options={rangeOptions}
            />
            {!isIncludeCurrentDisabled &&
              customReportItems.includeCurrentInterval && (
                <Tooltip
                  placement="bottom start"
                  content={
                    <Text>
                      <Trans>Current month</Trans>
                    </Text>
                  }
                  style={{
                    ...styles.tooltip,
                    lineHeight: 1.5,
                    padding: '6px 10px',
                    marginTop: 5,
                  }}
                >
                  <Text style={{ marginLeft: 10 }}>+1</Text>
                </Tooltip>
              )}
          </View>
        ) : null}
        {!customReportItems.isDateStatic &&
          customReportItems.dateRange === 'Rolling window' && (
            <>
              <View
                style={{
                  flexDirection: 'row',
                  padding: 5,
                  alignItems: 'center',
                }}
              >
                <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
                  <Trans>From:</Trans>
                </Text>
                <DayMonthSelect
                  value={customReportItems.startDate.slice(5)}
                  onChange={value =>
                    onChangeRollingWindow(
                      value,
                      customReportItems.endDate.slice(5),
                    )
                  }
                />
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  padding: 5,
                  alignItems: 'center',
                }}
              >
                <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
                  <Trans>To:</Trans>
                </Text>
                <DayMonthSelect
                  value={customReportItems.endDate.slice(5)}
                  onChange={value =>
                    onChangeRollingWindow(
                      customReportItems.startDate.slice(5),
                      value,
                    )
                  }
                />
              </View>
              <Text
                style={{
                  ...styles.verySmallText,
                  color: theme.pageTextLight,
                  padding: 5,
                }}
              >
                <Trans>The window moves forward a year at a time.</Trans>
              </Text>
            </>
          )}
        {customReportItems.isDateStatic && (
          <>
            <View
              style={{
                flexDirection: 'row',
                padding: 5,
                alignItems: 'center',
              }}
            >
              <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
                <Trans>From:</Trans>
              </Text>
              <Select
                onChange={newValue =>
                  onChangeDates(
                    ...validateStart(
                      earliestTransaction,
                      latestTransaction,
                      newValue,
                      customReportItems.endDate,
                      customReportItems.interval,
                      firstDayOfWeekIdx,
                    ),
                  )
                }
                value={customReportItems.startDate}
                defaultLabel={monthUtils.format(
                  customReportItems.startDate,
                  getIntervalFormat(customReportItems.interval, dateFormat),
                  locale,
                )}
                options={allIntervals.map(({ name, pretty }) => [name, pretty])}
              />
            </View>
            <View
              style={{
                flexDirection: 'row',
                padding: 5,
                alignItems: 'center',
              }}
            >
              <Text style={{ width: 50, textAlign: 'right', marginRight: 5 }}>
                <Trans>To:</Trans>
              </Text>
              <Select
                onChange={newValue =>
                  onChangeDates(
                    ...validateEnd(
                      earliestTransaction,
                      latestTransaction,
                      customReportItems.startDate,
                      newValue,
                      customReportItems.interval,
                      firstDayOfWeekIdx,
                    ),
                  )
                }
                value={endIntervalValue}
                defaultLabel={monthUtils.format(
                  endIntervalValue,
                  getIntervalFormat(customReportItems.interval, dateFormat),
                  locale,
                )}
                options={allIntervals.map(({ name, pretty }) => [name, pretty])}
              />
            </View>
          </>
        )}
        <View
          style={{
            height: 1,
            backgroundColor: theme.pillBorderDark,
            marginTop: 10,
            flexShrink: 0,
          }}
        />
      </View>
      <View
        style={{
          marginTop: 10,
          minHeight: 200,
        }}
      >
        {isComplexCategoryCondition ? (
          <Information>
            <Trans>
              Remove active category filters to show the category selector.
            </Trans>
          </Information>
        ) : (
          <CategorySelector
            categoryGroups={categories.grouped.filter(f => {
              return customReportItems.showHiddenCategories || !f.hidden
                ? true
                : false;
            })}
            selectedCategories={selectedCategories || []}
            setSelectedCategories={e => {
              setSelectedCategories(e);
              onReportChange({ type: 'modify' });
            }}
            showHiddenCategories={customReportItems.showHiddenCategories}
          />
        )}
      </View>
    </View>
  );
}

function clampLeapDay(dayMonth: string) {
  return dayMonth === '02-29' ? '02-28' : dayMonth;
}
