import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Dialog, DialogTrigger } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { DateRangePicker } from '@actual-app/components/date-range-picker';
import type { DateRangePreset } from '@actual-app/components/date-range-picker';
import { SvgCopy, SvgTrash } from '@actual-app/components/icons/v1';
import { SvgDownloadThickBottom } from '@actual-app/components/icons/v2';
import { Input } from '@actual-app/components/input';
import { Popover } from '@actual-app/components/popover';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import { FIELD_TYPES, getValidOps } from '@actual-app/core/shared/rules';
import type {
  RuleConditionEntity,
  TimeFrame,
} from '@actual-app/core/types/models';

import { AppliedFilters } from '#components/filters/AppliedFilters';
import { FilterButton } from '#components/filters/FiltersMenu';
import { buildDateRangePresets } from '#components/reports/dateRangePresets';
import { clampMonthRangeToBounds } from '#components/reports/monthRange';
import {
  asMonthSlidingTimeFrame,
  calculateTimeRange,
} from '#components/reports/reportRanges';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLanguage } from '#hooks/useLocale';
import { useRuleConditionFilters } from '#hooks/useRuleConditionFilters';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import type { AppDispatch } from '#redux/store';

import {
  normalizeQueryTimeFrameEnd,
  normalizeQueryTimeFrameStart,
} from './queryTimeFrame';

type QueryConfig = {
  conditions?: RuleConditionEntity[];
  conditionsOp?: 'and' | 'or';
  timeFrame?: TimeFrame;
};

// Rule validation doesn't check all the values rendered by AppliedFilters.
function hasValidFilterShape(condition: RuleConditionEntity | null) {
  if (!condition || !getValidOps(condition.field).includes(condition.op)) {
    return false;
  }

  const { field, op, value, customName } = condition;
  if (customName != null && typeof customName !== 'string') {
    return false;
  }
  // Value renders any pair of bounds as a range, even on a recurring date.
  if (field === 'date' && value && typeof value === 'object') {
    return op === 'isbetween' || !('num1' in value || 'num2' in value);
  }
  const isBudgetOp = op === 'onBudget' || op === 'offBudget';
  if (
    op === 'oneOf' ||
    op === 'notOneOf' ||
    (isBudgetOp && Array.isArray(value))
  ) {
    return (
      Array.isArray(value) && value.every(item => typeof item === 'string')
    );
  }
  if (FIELD_TYPES.get(field) === 'id') {
    return (
      typeof value === 'string' ||
      (value === null && (op === 'is' || op === 'isNot')) ||
      (value == null && isBudgetOp)
    );
  }
  return true;
}

export function normalizeMonthRangeForPicker(start: string, end: string) {
  return [monthUtils.getMonth(start), monthUtils.getMonth(end)] satisfies [
    string,
    string,
  ];
}

export function normalizeMonthPickerSelectionForQuery(
  start: string,
  end: string,
) {
  return [
    normalizeQueryTimeFrameStart(start),
    normalizeQueryTimeFrameEnd(end),
  ] satisfies [string, string];
}

export function resolveQueryTimeFrameDates(timeFrame?: Partial<TimeFrame>) {
  const start =
    timeFrame?.start || monthUtils.dayFromDate(monthUtils.currentMonth());
  const end = timeFrame?.end || monthUtils.currentDay();
  const mode = timeFrame?.mode;

  if (mode == null || mode === 'static') {
    return [start, end] satisfies [string, string];
  }

  const [liveStart, liveEnd] = calculateTimeRange(
    asMonthSlidingTimeFrame({ start, end, mode }),
  );

  return [
    normalizeQueryTimeFrameStart(liveStart),
    normalizeQueryTimeFrameEnd(liveEnd),
  ] satisfies [string, string];
}

export function shouldIgnoreMonthPickerNoop(
  startDate: string,
  endDate: string,
  nextStart: string,
  nextEnd: string,
) {
  const [currentStartMonth, currentEndMonth] = normalizeMonthRangeForPicker(
    startDate,
    endDate,
  );

  return currentStartMonth === nextStart && currentEndMonth === nextEnd;
}

export function canRenderDateRangePicker(
  isTransactionBoundsReady: boolean,
  earliestMonth: string,
  latestMonth: string,
) {
  return (
    isTransactionBoundsReady && Boolean(earliestMonth) && Boolean(latestMonth)
  );
}

export function calculateDateRangeBoundMonths(
  earliestTransaction: { date: string } | null,
  latestTransaction: { date: string } | null,
) {
  const currentMonth = monthUtils.currentMonth();
  const currentDay = monthUtils.currentDay();

  const earliestTransactionDate = earliestTransaction
    ? earliestTransaction.date
    : currentDay;
  const latestTransactionDate = latestTransaction
    ? latestTransaction.date
    : currentDay;

  const computedEarliestMonth = earliestTransaction
    ? monthUtils.getMonth(earliestTransaction.date)
    : currentMonth;
  const latestTransactionMonth = latestTransaction
    ? monthUtils.getMonth(latestTransaction.date)
    : currentMonth;

  const computedLatestMonth =
    latestTransactionMonth > currentMonth
      ? latestTransactionMonth
      : currentMonth;

  return {
    earliestMonth: computedEarliestMonth,
    latestMonth: computedLatestMonth,
    earliestTransactionDate,
    latestTransactionDate,
  };
}

type PresetTimeRangeMode = Exclude<
  TimeFrame['mode'],
  'sliding-window' | 'static'
>;

function isPresetTimeRangeMode(
  mode: TimeFrame['mode'],
): mode is PresetTimeRangeMode {
  return !['sliding-window', 'static'].includes(mode);
}

type Queries = Record<string, QueryConfig>;
export type QueryUpdater = (queries: Queries) => Queries;

type QueryManagerProps = {
  queries: Queries;
  onQueriesChange: (update: QueryUpdater) => void;
};

export function QueryManager({ queries, onQueriesChange }: QueryManagerProps) {
  const { t } = useTranslation();
  const [newQueryName, setNewQueryName] = useState('');
  const [isAddingQuery, setIsAddingQuery] = useState(false);
  const dispatch = useDispatch();

  function handleAddQuery() {
    if (!newQueryName.trim()) return;

    if (queries[newQueryName]) {
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t('Query with this name already exists'),
          },
        }),
      );
      return;
    }

    onQueriesChange(current => ({
      ...current,
      [newQueryName]: {
        conditions: [],
        conditionsOp: 'and',
        timeFrame: {
          start: monthUtils.firstDayOfMonth(monthUtils.currentDay()),
          end: monthUtils.currentDay(),
          mode: 'sliding-window',
        },
      },
    }));

    setNewQueryName('');
    setIsAddingQuery(false);
  }

  function handleRemoveQuery(queryName: string) {
    onQueriesChange(current => {
      const next = { ...current };
      delete next[queryName];
      return next;
    });
  }

  function handleUpdateQuery(queryName: string, config: QueryConfig) {
    onQueriesChange(current =>
      Object.hasOwn(current, queryName)
        ? { ...current, [queryName]: config }
        : current,
    );
  }

  return (
    <View style={{ padding: 20, flex: 1, minWidth: 400 }}>
      <View
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: 600 }}>
          <Trans>Query Definitions</Trans>
        </Text>
        <Button
          variant="primary"
          onPress={() => setIsAddingQuery(!isAddingQuery)}
        >
          {isAddingQuery ? <Trans>Cancel</Trans> : <Trans>Add Query</Trans>}
        </Button>
      </View>

      {isAddingQuery && (
        <View
          style={{
            padding: 16,
            border: `1px solid ${theme.tableBorder}`,
            borderRadius: 4,
            marginBottom: 16,
            backgroundColor: theme.tableBackground,
          }}
        >
          <View style={{ display: 'flex', flexDirection: 'row', gap: 8 }}>
            <Input
              placeholder={t("Query name (e.g., 'expenses', 'income')")}
              value={newQueryName}
              onChange={e => setNewQueryName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  handleAddQuery();
                }
              }}
              style={{ flex: 1 }}
            />
            <Button variant="primary" onPress={handleAddQuery}>
              <Trans>Create</Trans>
            </Button>
          </View>
        </View>
      )}

      {Object.entries(queries).length === 0 ? (
        <View
          style={{
            padding: 32,
            textAlign: 'center',
            color: theme.pageTextSubdued,
            border: `1px dashed ${theme.tableBorder}`,
            borderRadius: 4,
            maxWidth: 400,
          }}
        >
          <Text>
            <Trans>
              No queries defined. Click 'Add Query' to create your first query.
            </Trans>
          </Text>
          <Text size="small" style={{ marginTop: spacing.sm }}>
            <Trans>
              Queries allow you to reference filtered transaction data in your
              formulas using QUERY("queryName") or QUERY_COUNT("queryName")
            </Trans>
          </Text>
        </View>
      ) : (
        <View style={{ display: 'block' }}>
          {Object.entries(queries).map(([queryName, config]) => (
            <QueryItem
              key={queryName}
              queryName={queryName}
              defaultConfig={config}
              onUpdate={newConfig => handleUpdateQuery(queryName, newConfig)}
              onRemove={() => handleRemoveQuery(queryName)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

type QueryItemProps = {
  queryName: string;
  defaultConfig: QueryConfig;
  onUpdate: (config: QueryConfig) => void;
  onRemove: () => void;
};

function QueryItem({
  queryName,
  defaultConfig,
  onUpdate,
  onRemove,
}: QueryItemProps) {
  const language = useLanguage();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const { t } = useTranslation();
  const [importJsonText, setImportJsonText] = useState('');
  const [importState, setImportState] = useState<
    'closed' | 'open' | 'validating'
  >('closed');
  const isImporting = importState === 'validating';
  const dispatch = useDispatch<AppDispatch>();
  const pendingImport = useRef<{ config: QueryConfig } | null>(null);

  const onImportOpenChange = useCallback((open: boolean) => {
    pendingImport.current = null;
    setImportState(open ? 'open' : 'closed');
  }, []);

  // An import belongs to this query only until it is replaced or removed.
  useLayoutEffect(() => {
    return () => {
      if (pendingImport.current?.config === defaultConfig) {
        onImportOpenChange(false);
      }
    };
  }, [defaultConfig, onImportOpenChange]);

  // Time range state
  const [initialStartDate, initialEndDate] = resolveQueryTimeFrameDates(
    defaultConfig.timeFrame,
  );
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);

  const [earliestMonth, setEarliestMonth] = useState(monthUtils.currentMonth());
  const [latestMonth, setLatestMonth] = useState(monthUtils.currentMonth());
  const [isTransactionBoundsReady, setIsTransactionBoundsReady] =
    useState(false);
  const [earliestTransaction, setEarliestTransaction] = useState(
    monthUtils.currentDay(),
  );
  const [latestTransaction, setLatestTransaction] = useState(
    monthUtils.currentDay(),
  );

  const timeRangeRef = useRef<string>(
    defaultConfig.timeFrame?.mode || 'sliding-window',
  );

  // Fetch transaction bounds for per-query date picker limits and presets.
  useEffect(() => {
    async function run() {
      try {
        const [earliestTransactionResult, latestTransactionResult] =
          await Promise.all([
            send('get-earliest-transaction').catch(() => null),
            send('get-latest-transaction').catch(() => null),
          ]);

        const computedBounds = calculateDateRangeBoundMonths(
          earliestTransactionResult,
          latestTransactionResult,
        );

        setEarliestTransaction(computedBounds.earliestTransactionDate);
        setLatestTransaction(computedBounds.latestTransactionDate);

        // Make sure the month selects are at least populated with a
        // year's worth of months. We can undo this when we have fancier
        // date selects.
        let computedEarliestMonth = computedBounds.earliestMonth;
        const yearAgo = monthUtils.subMonths(computedBounds.latestMonth, 12);
        if (computedEarliestMonth > yearAgo) {
          computedEarliestMonth = yearAgo;
        }

        setEarliestMonth(computedEarliestMonth);
        setLatestMonth(computedBounds.latestMonth);
      } finally {
        setIsTransactionBoundsReady(true);
      }
    }
    void run();
  }, []);

  const filters = useRuleConditionFilters(
    defaultConfig.conditions,
    defaultConfig.conditionsOp,
  );
  const [filterEdits, setFilterEdits] = useState(() => new AbortController());

  const prevFiltersRef = useRef({
    conditions: filters.conditions,
    conditionsOp: filters.conditionsOp,
  });

  const sendUpdate = useCallback(
    (
      conditions = filters.conditions,
      conditionsOp = filters.conditionsOp,
      newStartDate = startDate,
      newEndDate = endDate,
      mode = timeRangeRef.current as TimeFrame['mode'],
    ) => {
      timeRangeRef.current = mode;
      prevFiltersRef.current = { conditions, conditionsOp };
      onUpdate({
        conditions,
        conditionsOp,
        timeFrame: {
          start: newStartDate,
          end: newEndDate,
          mode,
        },
      });
    },
    [
      filters.conditions,
      filters.conditionsOp,
      timeRangeRef,
      startDate,
      endDate,
      onUpdate,
    ],
  );

  useEffect(() => {
    // A previous filter can finish validating behind the import dialog.
    // Publish it only if the import fails or is cancelled.
    if (isImporting) return;

    const prev = prevFiltersRef.current;
    const conditionsChanged =
      JSON.stringify(prev.conditions) !== JSON.stringify(filters.conditions);
    const conditionsOpChanged = prev.conditionsOp !== filters.conditionsOp;

    if (conditionsChanged || conditionsOpChanged) {
      sendUpdate();
    }
  }, [filters.conditions, filters.conditionsOp, isImporting, sendUpdate]);

  async function handleExport() {
    const config = {
      conditions: filters.conditions,
      conditionsOp: filters.conditionsOp,
      timeFrame: {
        start: startDate,
        end: endDate,
        mode: timeRangeRef.current as TimeFrame['mode'],
      },
    };

    const jsonString = JSON.stringify(config, null, 2);

    try {
      await navigator.clipboard.writeText(jsonString);
      dispatch(
        addNotification({
          notification: {
            type: 'message',
            message: t('Query configuration copied to clipboard'),
          },
        }),
      );
    } catch {
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t('Failed to copy to clipboard'),
          },
        }),
      );
    }
  }

  function showImportError() {
    dispatch(
      addNotification({
        notification: {
          type: 'error',
          message: t('Invalid JSON. Please check your input.'),
        },
      }),
    );
  }

  async function handleImport() {
    const request = { config: defaultConfig };
    pendingImport.current = request;
    setImportState('validating');
    try {
      const { conditions, conditionsOp, timeFrame } =
        JSON.parse(importJsonText);
      if (
        !Array.isArray(conditions) ||
        !conditions.every(hasValidFilterShape) ||
        (conditionsOp !== 'and' && conditionsOp !== 'or') ||
        typeof timeFrame?.mode !== 'string' ||
        !Object.hasOwn(timeRangeLabels, timeFrame.mode)
      ) {
        return showImportError();
      }

      const { error } = await send('rule-validate', {
        conditions,
        actions: [],
      });
      if (pendingImport.current !== request) {
        return;
      }
      if (error) {
        return showImportError();
      }

      const start = normalizeQueryTimeFrameStart(timeFrame.start);
      const end = normalizeQueryTimeFrameEnd(timeFrame.end);
      // Discard any outstanding additions to the filters being replaced.
      filterEdits.abort();
      setFilterEdits(new AbortController());
      filters.onApply({ conditions, conditionsOp, id: null });
      setStartDate(start);
      setEndDate(end);
      sendUpdate(conditions, conditionsOp, start, end, timeFrame.mode);
      setImportJsonText('');
    } catch {
      if (pendingImport.current === request) {
        showImportError();
      }
    } finally {
      if (pendingImport.current === request) {
        onImportOpenChange(false);
      }
    }
  }

  const timeRangeMode = timeRangeRef.current as TimeFrame['mode'];
  const isPresetTimeRange = isPresetTimeRangeMode(timeRangeMode);
  const timeRangeLabels = {
    'sliding-window': t('Live'),
    static: t('Static'),
    full: t('All time'),
    lastMonth: t('Last month'),
    lastYear: t('Last year'),
    yearToDate: t('Year to date'),
    priorYearToDate: t('Prior year to date'),
    currentQuarter: t('Current quarter'),
    previousQuarter: t('Previous quarter'),
  } satisfies Record<TimeFrame['mode'], string>;
  const timeRangeLabel = timeRangeLabels[timeRangeMode];
  const presetTimeRangeLabels = {
    full: t('All time transactions'),
    lastMonth: t('Last month transactions'),
    lastYear: t('Last year transactions'),
    yearToDate: t('Year to date transactions'),
    priorYearToDate: t('Prior year to date transactions'),
    currentQuarter: t('Current quarter transactions'),
    previousQuarter: t('Previous quarter transactions'),
  } satisfies Record<PresetTimeRangeMode, string>;
  const presetTimeRangeLabel = isPresetTimeRange
    ? presetTimeRangeLabels[timeRangeMode]
    : null;

  function formatDayLabel(date: string) {
    return monthUtils.format(date, dateFormat);
  }

  const [pickerStartDate, pickerEndDate] = clampMonthRangeToBounds(
    ...normalizeMonthRangeForPicker(startDate, endDate),
    earliestMonth,
    latestMonth,
  );

  const presets: DateRangePreset[] = buildDateRangePresets({
    t,
    onSelectRange: ([rangeStart, rangeEnd, rangeMode]) => {
      const [normalizedRangeStart, normalizedRangeEnd] =
        normalizeMonthPickerSelectionForQuery(rangeStart, rangeEnd);

      setStartDate(normalizedRangeStart);
      setEndDate(normalizedRangeEnd);
      sendUpdate(
        filters.conditions,
        filters.conditionsOp,
        normalizedRangeStart,
        normalizedRangeEnd,
        rangeMode,
      );
    },
    earliestTransaction,
    latestTransaction,
    show1Month: true,
    includeAllTime: true,
  });

  const isDateRangePickerReady = canRenderDateRangePicker(
    isTransactionBoundsReady,
    earliestMonth,
    latestMonth,
  );

  return (
    <View
      style={{
        padding: 16,
        marginBottom: 16,
        border: `1px solid ${theme.tableBorder}`,
        borderRadius: 4,
        backgroundColor: theme.tableBackground,
        display: 'block',
        flex: 1,
      }}
    >
      <View
        style={{
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 12,
        }}
      >
        <View
          style={{
            display: 'flex',
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontWeight: 600, fontFamily: 'monospace' }}>
            {`QUERY("${queryName}")`}
          </Text>
        </View>
        <View
          style={{
            display: 'flex',
            flexDirection: 'row',
            gap: 8,
            justifyContent: 'flex-end',
            alignItems: 'center',
          }}
        >
          <View style={{ display: 'flex', flexDirection: 'row', gap: 4 }}>
            <Button
              variant="bare"
              onPress={handleExport}
              aria-label={t('Export query configuration')}
            >
              <SvgCopy style={{ width: 13, height: 13 }} />
            </Button>
            <DialogTrigger
              isOpen={importState !== 'closed'}
              onOpenChange={onImportOpenChange}
            >
              <Button
                variant="bare"
                aria-label={t('Import query configuration')}
              >
                <SvgDownloadThickBottom style={{ width: 13, height: 13 }} />
              </Button>
              <Popover shouldCloseOnInteractOutside={() => !isImporting}>
                <Dialog aria-busy={isImporting}>
                  <View style={{ padding: 16, minWidth: 400 }}>
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        marginBottom: 12,
                      }}
                    >
                      <Trans>Import Query Configuration</Trans>
                    </Text>
                    <Text
                      size="small"
                      style={{
                        color: theme.pageTextSubdued,
                        marginBottom: spacing.sm,
                      }}
                    >
                      {isImporting ? (
                        <Trans>Import is running...</Trans>
                      ) : (
                        <Trans>Paste the JSON configuration below:</Trans>
                      )}
                    </Text>
                    <textarea
                      value={importJsonText}
                      readOnly={isImporting}
                      onChange={e => setImportJsonText(e.target.value)}
                      placeholder={JSON.stringify(
                        {
                          conditions: [],
                          conditionsOp: 'and',
                          timeFrame: {
                            start: '',
                            end: '',
                            mode: 'sliding-window',
                          },
                        },
                        null,
                        2,
                      )}
                      style={{
                        width: '100%',
                        height: 200,
                        padding: 8,
                        border: `1px solid ${theme.formInputBorder}`,
                        borderRadius: 4,
                        backgroundColor: theme.tableBackground,
                        color: theme.formInputText,
                        fontFamily: 'monospace',
                        fontSize: 12,
                        resize: 'vertical',
                        outline: 'none',
                      }}
                    />
                    <View
                      style={{
                        display: 'flex',
                        flexDirection: 'row',
                        gap: 8,
                        marginTop: 12,
                        justifyContent: 'flex-end',
                      }}
                    >
                      <Button variant="bare" slot="close">
                        <Trans>Cancel</Trans>
                      </Button>
                      <Button
                        variant="primary"
                        onPress={handleImport}
                        isPending={isImporting}
                      >
                        <Trans>Import</Trans>
                      </Button>
                    </View>
                  </View>
                </Dialog>
              </Popover>
            </DialogTrigger>
            <Button variant="bare" onPress={onRemove}>
              <SvgTrash style={{ width: 13, height: 13 }} />
            </Button>
          </View>
        </View>
      </View>

      <View style={{ marginBottom: 12 }}>
        <View
          style={{
            display: 'flex',
            flexDirection: 'row',
            justifyContent: 'flex-end',
            gap: 8,
            marginTop: 16,
            alignItems: 'center',
          }}
        >
          <Button
            style={{ minWidth: 50 }}
            variant={timeRangeMode === 'static' ? 'normal' : 'primary'}
            onPress={() => {
              const newMode =
                timeRangeMode === 'static' ? 'sliding-window' : 'static';
              const [newStart, newEnd] = calculateTimeRange(
                asMonthSlidingTimeFrame({
                  start: startDate,
                  end: endDate,
                  mode: newMode,
                }),
              );

              setStartDate(newStart);
              setEndDate(newEnd);
              sendUpdate(
                filters.conditions,
                filters.conditionsOp,
                newStart,
                newEnd,
                newMode,
              );
            }}
          >
            {timeRangeLabel}
          </Button>
          {isDateRangePickerReady ? (
            <DateRangePicker
              start={pickerStartDate}
              end={pickerEndDate}
              minDate={earliestMonth}
              maxDate={latestMonth}
              granularities={['month']}
              locale={language}
              formatDayLabel={formatDayLabel}
              labels={{
                selectBy: t('Select by'),
                quickSelect: t('Quick select'),
                month: t('Month'),
                day: t('Day'),
                previous: t('Previous'),
                next: t('Next'),
                previousMonth: t('Previous month'),
                nextMonth: t('Next month'),
                year: t('Year'),
                dateRange: t('Date range'),
              }}
              presets={presets}
              onChangeDates={(newStart, newEnd) => {
                if (
                  shouldIgnoreMonthPickerNoop(
                    startDate,
                    endDate,
                    newStart,
                    newEnd,
                  )
                ) {
                  return;
                }

                const [normalizedStart, normalizedEnd] =
                  normalizeMonthPickerSelectionForQuery(newStart, newEnd);

                setStartDate(normalizedStart);
                setEndDate(normalizedEnd);
                sendUpdate(
                  filters.conditions,
                  filters.conditionsOp,
                  normalizedStart,
                  normalizedEnd,
                  'static',
                );
              }}
            />
          ) : (
            <Button
              variant="normal"
              isDisabled
              aria-label={t('Loading date range...')}
            >
              {t('Loading date range...')}
            </Button>
          )}
        </View>

        {presetTimeRangeLabel ? (
          <Input
            value={presetTimeRangeLabel}
            readOnly
            disabled
            style={{
              width: '100%',
              marginTop: 8,
              textAlign: 'center',
            }}
          />
        ) : null}
      </View>

      <View style={{ marginBottom: spacing.sm, flex: 1 }}>
        <Text
          size="small"
          style={{
            fontWeight: 500,
            marginBottom: 6,
            color: theme.pageTextSubdued,
          }}
        >
          <Trans>Filters:</Trans>
        </Text>
        <View
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            maxWidth: 400,
            flex: 1,
          }}
        >
          {filters.conditions.length > 0 && (
            <AppliedFilters
              conditions={filters.conditions}
              onUpdate={filters.onUpdate}
              onDelete={filters.onDelete}
              conditionsOp={filters.conditionsOp}
              onConditionsOpChange={filters.onConditionsOpChange}
              style={{ maxWidth: '100%' }}
            />
          )}
          <FilterButton
            compact={false}
            onApply={condition => {
              if (!filterEdits.signal.aborted) {
                filters.onApply(condition);
              }
            }}
            hover={false}
          />
        </View>
      </View>
    </View>
  );
}
