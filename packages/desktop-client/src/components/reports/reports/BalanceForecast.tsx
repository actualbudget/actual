import { useEffect, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Select } from '@actual-app/components/select';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  BalanceForecastWidget,
  RuleConditionEntity,
  TimeFrame,
} from '@actual-app/core/types/models';
import type {
  ForecastSeries,
  ForecastSource,
} from '@actual-app/core/types/models/forecast';
import * as d from 'date-fns';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { v4 as uuidv4 } from 'uuid';

import { EditablePageHeaderTitle } from '#components/EditablePageHeaderTitle';
import { FinancialText } from '#components/FinancialText';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MobilePageHeader, Page, PageHeader } from '#components/Page';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { Container } from '#components/reports/Container';
import { getCustomTick } from '#components/reports/getCustomTick';
import { computePadding } from '#components/reports/graphs/util/computePadding';
import { Header } from '#components/reports/Header';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { BalanceForecastContributors } from '#components/reports/reports/BalanceForecastContributors';
import { useAccounts } from '#hooks/useAccounts';
import { useBalanceForecastSeries } from '#hooks/useBalanceForecast';
import { useDashboardWidget } from '#hooks/useDashboardWidget';
import { useFormat } from '#hooks/useFormat';
import { useLocale } from '#hooks/useLocale';
import { useNavigate } from '#hooks/useNavigate';
import { usePrivacyMode } from '#hooks/usePrivacyMode';
import { useRuleConditionFilters } from '#hooks/useRuleConditionFilters';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import { useUpdateDashboardWidgetMutation } from '#reports/mutations';

import {
  countForecastScheduledOccurrences,
  getZeroCrossingGradientOffset,
} from './balanceForecastChartData';
import {
  buildFromTodayForecastPresets,
  FORECAST_FUTURE_MONTHS,
  getForecastRangeMonths,
  resolveBalanceForecastRange,
} from './balanceForecastRange';
import { buildForecastSeriesChart } from './balanceForecastSeries';
import {
  ForecastInflationCaption,
  ForecastInflationSettings,
} from './ForecastInflationSettings';
import {
  isDisplayableForecastBalance,
  readForecastInflation,
} from './forecastPurchasingPower';
import { ForecastSeriesEditor } from './ForecastSeriesEditor';
import { getForecastSeriesStyle } from './ForecastSeriesKey';
import { ForecastSeriesSummary } from './ForecastSeriesSummary';
import { ForecastSeriesTooltip } from './ForecastSeriesTooltip';

export function BalanceForecast() {
  const params = useParams();
  const { data: widget, isLoading } = useDashboardWidget<BalanceForecastWidget>(
    {
      id: params.id,
      type: 'balance-forecast-card',
    },
  );

  if (isLoading) {
    return <LoadingIndicator />;
  }

  return <BalanceForecastInner key={widget?.id ?? 'new'} widget={widget} />;
}

type BalanceForecastInnerProps = {
  widget?: BalanceForecastWidget;
};

function BalanceForecastInner({ widget }: BalanceForecastInnerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isNarrowWidth } = useResponsive();
  const updateDashboardWidgetMutation = useUpdateDashboardWidgetMutation();
  const format = useFormat();
  const privacyMode = usePrivacyMode();
  const locale = useLocale();
  const dispatch = useDispatch();
  const { data: accounts = [] } = useAccounts();
  const [firstDayOfWeekIdx] = useSyncedPref('firstDayOfWeekIdx');
  const [budgetTypePref] = useSyncedPref('budgetType');
  const budgetType = budgetTypePref === 'tracking' ? 'tracking' : 'envelope';

  const {
    conditions,
    conditionsOp,
    onApply: onApplyFilter,
    onDelete: onDeleteFilter,
    onUpdate: onUpdateFilter,
    onConditionsOpChange,
  } = useRuleConditionFilters<RuleConditionEntity>(
    widget?.meta?.conditions,
    widget?.meta?.conditionsOp,
  );

  const [allMonths, setAllMonths] = useState<Array<{
    name: string;
    pretty: string;
  }> | null>(null);

  const currentMonth = monthUtils.currentMonth();
  const lastFutureMonth = monthUtils.addMonths(
    currentMonth,
    FORECAST_FUTURE_MONTHS - 1,
  );
  const [selectedStart, setStart] = useState(
    widget?.meta?.timeFrame?.start ?? widget?.meta?.startDate ?? currentMonth,
  );
  const [selectedEnd, setEnd] = useState(
    widget?.meta?.timeFrame?.end ??
      widget?.meta?.endDate ??
      monthUtils.addMonths(currentMonth, 11),
  );
  const [mode, setMode] = useState<TimeFrame['mode']>(
    widget?.meta?.timeFrame?.mode ?? 'static',
  );
  const [granularity, setGranularity] = useState<'Daily' | 'Monthly'>(
    widget?.meta?.granularity ?? 'Monthly',
  );
  const [yAxisBase, setYaxisbase] = useState<'Auto' | 'Zero-Based'>(
    widget?.meta?.yAxisBase ?? 'Auto',
  );
  const [source, setSource] = useState<ForecastSource>(
    widget?.meta?.source === 'tracking-budget' && budgetType === 'tracking'
      ? 'tracking-budget'
      : 'schedules',
  );
  const isTrackingBudgetForecast = source === 'tracking-budget';
  const [series, setSeries] = useState<ForecastSeries[] | undefined>(
    widget?.meta?.series?.length ? widget.meta.series : undefined,
  );
  const [isEditingSeries, setIsEditingSeries] = useState(false);
  const [isEditingInflation, setIsEditingInflation] = useState(false);
  const [inflation, setInflation] = useState(() =>
    readForecastInflation(widget?.meta?.assumptions),
  );
  const activeSeries = isTrackingBudgetForecast ? undefined : series;
  const [monthsFromToday, setMonthsFromToday] = useState(
    resolveBalanceForecastRange(widget?.meta, source).monthsFromToday,
  );
  const { start, end, startDate, endDate } = resolveBalanceForecastRange(
    {
      timeFrame: { start: selectedStart, end: selectedEnd, mode },
      monthsFromToday,
    },
    source,
  );
  const startsToday =
    monthsFromToday !== undefined && !isTrackingBudgetForecast;

  useEffect(() => {
    if (budgetType !== 'tracking' && source === 'tracking-budget') {
      setSource('schedules');
    }
  }, [budgetType, source]);

  const selectedAccountIds = useMemo(
    () => widget?.meta?.accounts ?? accounts.map(a => a.id),
    [accounts, widget?.meta?.accounts],
  );
  const hasMonthOptions = allMonths != null;
  const {
    data: forecasts,
    error,
    isFetching,
    isPlaceholderData,
    isPending: isLoading,
  } = useBalanceForecastSeries({
    series: activeSeries,
    accountIds: isTrackingBudgetForecast
      ? undefined
      : widget
        ? selectedAccountIds
        : undefined,
    conditions: isTrackingBudgetForecast ? undefined : conditions,
    conditionsOp: isTrackingBudgetForecast ? undefined : conditionsOp,
    startDate,
    endDate,
    includeAccountlessSchedules: isTrackingBudgetForecast
      ? undefined
      : widget?.meta?.accounts === undefined,
    source,
    enabled: hasMonthOptions,
  });
  const forecastData = forecasts?.[0]?.forecast;
  const errorMessage =
    error instanceof Error
      ? error.message
      : error
        ? t('Failed to load forecast')
        : null;
  const normalizedForecastData = forecastData ?? null;
  const hasFilters = !isTrackingBudgetForecast && conditions.length > 0;
  const committedChartRange = useRef({ start, end });

  const defaultTitle = t('Balance Forecast');
  const title = widget?.meta?.name || defaultTitle;
  function onSaveWidgetName(newName: string) {
    if (!widget) {
      throw new Error('No widget that could be saved.');
    }

    updateDashboardWidgetMutation.mutate({
      widget: {
        id: widget.id,
        meta: {
          ...widget.meta,
          name: newName || defaultTitle,
        },
      },
    });
  }

  async function onSaveWidget() {
    if (!widget) {
      throw new Error('No widget that could be saved.');
    }

    await send('dashboard-update-widget', {
      id: widget.id,
      meta: {
        ...widget.meta,
        conditions,
        conditionsOp,
        startDate: start,
        endDate: end,
        granularity: isTrackingBudgetForecast ? 'Monthly' : granularity,
        yAxisBase,
        source,
        assumptions: inflation,
        ...(series
          ? {
              series: series.map((line, index) => ({
                ...line,
                name:
                  line.name.trim() ||
                  t('Line {{number}}', { number: index + 1 }),
              })),
              accounts: series[0].accounts,
              conditions: series[0].conditions,
              conditionsOp: series[0].conditionsOp,
            }
          : {}),
        monthsFromToday: startsToday ? monthsFromToday : undefined,
        timeFrame: {
          start,
          end,
          mode,
        },
      },
    });
    dispatch(
      addNotification({
        notification: {
          type: 'message',
          message: t('Dashboard widget successfully saved.'),
        },
      }),
    );
  }

  const earliestTransaction =
    !allMonths || allMonths.length === 0
      ? currentMonth
      : (allMonths[allMonths.length - 1]?.name ?? currentMonth);

  useEffect(() => {
    let cancelled = false;

    async function loadMonths() {
      const currentMonthLocal = monthUtils.currentMonth();

      const earliestTransactionResponse = await send(
        'get-earliest-transaction',
      );

      const earliestMonth = earliestTransactionResponse
        ? monthUtils.monthFromDate(d.parseISO(earliestTransactionResponse.date))
        : monthUtils.subMonths(currentMonthLocal, 12);

      let futureEndMonth = monthUtils.addMonths(
        currentMonthLocal,
        FORECAST_FUTURE_MONTHS,
      );
      if (end > futureEndMonth) {
        futureEndMonth = end;
      }
      if (normalizedForecastData?.forecastEndDate) {
        const forecastEndMonth = monthUtils.monthFromDate(
          normalizedForecastData.forecastEndDate,
        );
        if (forecastEndMonth > futureEndMonth) {
          futureEndMonth = forecastEndMonth;
        }
      }

      const allMonthsArray = monthUtils
        .rangeInclusive(earliestMonth, futureEndMonth)
        .map(month => ({
          name: month,
          pretty: monthUtils.format(month, 'MMMM, yyyy', locale),
        }))
        .reverse();

      if (cancelled) {
        return;
      }

      setAllMonths(prev => {
        if (
          prev &&
          prev.length === allMonthsArray.length &&
          prev.every(
            (p, i) =>
              p.name === allMonthsArray[i]?.name &&
              p.pretty === allMonthsArray[i]?.pretty,
          )
        ) {
          return prev;
        }
        return allMonthsArray;
      });
    }
    void loadMonths();

    return () => {
      cancelled = true;
    };
  }, [locale, end, normalizedForecastData?.forecastEndDate]);

  const onChangeDates = (
    newStart: string,
    newEnd: string,
    newMode?: TimeFrame['mode'],
  ) => {
    setMonthsFromToday(undefined);
    setStart(newStart);
    setEnd(newEnd);
    if (newMode) {
      setMode(newMode);
    }
  };

  function onSourceChange(newSource: ForecastSource) {
    setSource(newSource);
    if (newSource === 'tracking-budget') {
      setGranularity('Monthly');
      if (monthsFromToday !== undefined) {
        setStart(currentMonth);
        setEnd(monthUtils.addMonths(currentMonth, monthsFromToday - 1));
        setMode('static');
        setMonthsFromToday(undefined);
      }
    }
  }

  function onToggleStartToday() {
    if (monthsFromToday !== undefined) {
      onChangeDates(
        currentMonth,
        monthUtils.addMonths(currentMonth, monthsFromToday - 1),
        'static',
      );
    } else {
      setMonthsFromToday(getForecastRangeMonths(start, end));
    }
  }

  const chartRange = isPlaceholderData
    ? committedChartRange.current
    : { start, end };
  useEffect(() => {
    if (normalizedForecastData && !isPlaceholderData) {
      committedChartRange.current = { start, end };
    }
  }, [end, isPlaceholderData, normalizedForecastData, start]);

  const comparison = buildForecastSeriesChart({
    forecasts,
    series: activeSeries?.map((line, index) => ({
      ...line,
      name: line.name.trim() || t('Line {{number}}', { number: index + 1 }),
    })),
    start: chartRange.start,
    end: chartRange.end,
    granularity,
    inflation,
  });
  const [firstLine] = comparison.lines;
  const chartData = firstLine?.points ?? [];
  const activeInflation = comparison.inflationOutOfRange
    ? undefined
    : inflation;
  const visibleChartData = activeSeries ? comparison.chartData : chartData;
  const formatYTick = (value: number) => {
    if (activeInflation && !isDisplayableForecastBalance(value)) {
      return '';
    }
    return getCustomTick(format(value, 'financial-no-decimals'), privacyMode);
  };
  const yAxisLeftPadding = computePadding(comparison.balances, formatYTick);
  const isUpdatingForecast = isFetching && isPlaceholderData;

  const scheduledOccurrenceCount = countForecastScheduledOccurrences({
    forecastData: normalizedForecastData,
    start: chartRange.start,
    end: chartRange.end,
    granularity,
  });

  if (!allMonths) {
    return <LoadingIndicator />;
  }

  if (isLoading && !normalizedForecastData) {
    return <LoadingIndicator />;
  }

  const { endingPoint, lowestPoint } = firstLine ?? {};
  const hasNegativeBalance = comparison.balances.some(balance => balance < 0);
  const zeroCrossingGradientOffset = getZeroCrossingGradientOffset(chartData);
  const todayReferenceDate =
    granularity === 'Daily'
      ? monthUtils.currentDay()
      : monthUtils.currentMonth();
  const todayReferenceIndex = visibleChartData.findIndex(
    dataPoint => dataPoint.date === todayReferenceDate,
  );
  const showsTodayReferenceLine = todayReferenceIndex !== -1;
  const todayReferenceLabel =
    granularity === 'Monthly'
      ? t('Current month')
      : t('Today · {{date}}', {
          date: d.format(monthUtils.parseDate(todayReferenceDate), 'MMM d', {
            locale,
          }),
        });
  const dateRangePresets = startsToday
    ? buildFromTodayForecastPresets(t, setMonthsFromToday)
    : undefined;
  const headerInlineContent = (
    <>
      {!isTrackingBudgetForecast && (
        <Button
          variant={startsToday ? 'primary' : 'normal'}
          size={isNarrowWidth ? 'extra-large' : undefined}
          aria-pressed={startsToday}
          onPress={onToggleStartToday}
        >
          <Trans>Start today</Trans>
        </Button>
      )}
      {budgetType === 'tracking' && (
        <Select
          value={source}
          onChange={onSourceChange}
          options={[
            ['schedules', t('Scheduled transactions')],
            ['tracking-budget', t('Tracking budget')],
          ]}
        />
      )}
      <Select
        value={granularity}
        onChange={setGranularity}
        disabled={isTrackingBudgetForecast}
        options={[
          ['Monthly', t('Monthly')],
          ['Daily', t('Daily')],
        ]}
      />
      <Select
        value={yAxisBase}
        onChange={setYaxisbase}
        disabled={isTrackingBudgetForecast}
        options={[
          ['Auto', t('Auto')],
          ['Zero-Based', t('Zero-Based')],
        ]}
      />
      <Button
        aria-expanded={isEditingInflation}
        aria-controls={
          isEditingInflation ? 'forecast-inflation-settings' : undefined
        }
        onPress={() => setIsEditingInflation(!isEditingInflation)}
      >
        <Trans>Inflation</Trans>
      </Button>
      {!isTrackingBudgetForecast && (
        <Button
          aria-expanded={isEditingSeries}
          aria-controls="forecast-series-editor"
          onPress={() => {
            if (!series) {
              setSeries([
                {
                  id: uuidv4(),
                  name: t('Line {{number}}', { number: 1 }),
                  accounts: widget?.meta?.accounts,
                  conditions,
                  conditionsOp,
                },
              ]);
            }
            setIsEditingSeries(!isEditingSeries);
          }}
        >
          {isEditingSeries ? (
            <Trans>Hide line editor</Trans>
          ) : series ? (
            <Trans>Edit lines</Trans>
          ) : (
            <Trans>Compare lines</Trans>
          )}
        </Button>
      )}
    </>
  );
  const headerChildren = widget ? (
    <Button variant="primary" onPress={onSaveWidget}>
      <Trans>Save widget</Trans>
    </Button>
  ) : null;

  return (
    <Page
      header={
        isNarrowWidth ? (
          <MobilePageHeader
            title={title}
            leftContent={
              <MobileBackButton onPress={() => navigate('/reports')} />
            }
          />
        ) : (
          <PageHeader
            title={
              widget ? (
                <EditablePageHeaderTitle
                  title={title}
                  onSave={onSaveWidgetName}
                />
              ) : (
                title
              )
            }
          />
        )
      }
      padding={0}
    >
      {isTrackingBudgetForecast || activeSeries ? (
        <Header
          allMonths={allMonths}
          start={start}
          end={end}
          earliestTransaction={earliestTransaction}
          latestTransaction={lastFutureMonth}
          mode={mode}
          firstDayOfWeekIdx={firstDayOfWeekIdx}
          onChangeDates={onChangeDates}
          showFutureRange
          granularities={
            isTrackingBudgetForecast ? undefined : ['month', 'day']
          }
          dateRangePresets={dateRangePresets}
          hideModeToggle
          inlineContent={headerInlineContent}
        >
          {headerChildren}
        </Header>
      ) : (
        <Header
          allMonths={allMonths}
          start={start}
          end={end}
          earliestTransaction={earliestTransaction}
          latestTransaction={lastFutureMonth}
          granularities={['month', 'day']}
          dateRangePresets={dateRangePresets}
          mode={mode}
          firstDayOfWeekIdx={firstDayOfWeekIdx}
          onChangeDates={onChangeDates}
          filters={conditions}
          onApply={onApplyFilter}
          onUpdateFilter={onUpdateFilter}
          onDeleteFilter={onDeleteFilter}
          conditionsOp={conditionsOp}
          onConditionsOpChange={onConditionsOpChange}
          showFutureRange
          hideModeToggle
          inlineContent={headerInlineContent}
        >
          {headerChildren}
        </Header>
      )}

      <View
        style={{
          backgroundColor: theme.tableBackground,
          padding: 20,
          paddingTop: 0,
          flex: activeSeries ? 1 : '1 0 auto',
          overflowY: 'auto',
        }}
      >
        {isEditingInflation && (
          <ForecastInflationSettings
            inflation={inflation}
            onApply={next => {
              setInflation(next);
              setIsEditingInflation(false);
            }}
          />
        )}
        {comparison.inflationOutOfRange && (
          <Text
            role="status"
            style={{ color: theme.errorText, paddingTop: 12 }}
          >
            <Trans>
              Showing nominal balances because the adjusted amounts are too
              large. Choose a lower inflation rate or a closer anchor date.
            </Trans>
          </Text>
        )}
        {activeSeries && isEditingSeries && (
          <ForecastSeriesEditor series={activeSeries} onChange={setSeries} />
        )}
        {startsToday && (
          <Text style={{ color: theme.pageTextLight, paddingTop: 12 }}>
            <Trans>
              This range moves forward from today. Monthly points show the
              balance on the last included day of each month.
            </Trans>
          </Text>
        )}
        {errorMessage ? (
          <div style={{ color: theme.errorText, marginBottom: 20 }}>
            {errorMessage}
          </div>
        ) : activeSeries ? (
          <View style={{ paddingTop: 16, flexShrink: 0 }}>
            {activeInflation && (
              <ForecastInflationCaption inflation={activeInflation} />
            )}
            <ForecastSeriesSummary lines={comparison.lines} />
          </View>
        ) : endingPoint ? (
          <View
            style={{
              alignItems: 'flex-end',
              textAlign: 'right',
              paddingTop: 20,
              marginBottom: 20,
            }}
          >
            <FinancialText
              style={{
                ...styles.largeText,
                fontWeight: 400,
                marginBottom: 5,
                color:
                  endingPoint.balance < 0 ? theme.errorText : theme.pageText,
              }}
            >
              <PrivacyFilter>
                {format(endingPoint.balance, 'financial')}
              </PrivacyFilter>
            </FinancialText>
            <View style={{ color: theme.pageTextLight }}>
              {activeInflation ? (
                <Trans>Ending purchasing power</Trans>
              ) : (
                <Trans>Ending Balance</Trans>
              )}
              : {startsToday ? chartRange.end : endingPoint.date}
            </View>
            {activeInflation && endingPoint.nominalBalance != null && (
              <View style={{ alignItems: 'flex-end', marginTop: 4 }}>
                <ForecastInflationCaption inflation={activeInflation} />
                <Text style={{ color: theme.pageTextLight, fontSize: 12 }}>
                  <Trans>Nominal ending balance</Trans>:{' '}
                  <FinancialText>
                    <PrivacyFilter>
                      {format(endingPoint.nominalBalance, 'financial')}
                    </PrivacyFilter>
                  </FinancialText>
                </Text>
              </View>
            )}
            {lowestPoint && lowestPoint.date !== endingPoint.date ? (
              <Text
                style={{
                  color: theme.pageTextLight,
                  fontSize: 12,
                  marginTop: 4,
                }}
              >
                {activeInflation ? (
                  <Trans>Lowest nominal balance</Trans>
                ) : (
                  <Trans>Lowest visible point</Trans>
                )}
                :{' '}
                <FinancialText>
                  <PrivacyFilter>
                    {format(lowestPoint.balance, 'financial')}
                  </PrivacyFilter>
                </FinancialText>{' '}
                ({lowestPoint.date})
              </Text>
            ) : null}
          </View>
        ) : null}

        <div style={{ flex: 1, minHeight: 300 }}>
          {errorMessage ? null : visibleChartData.length > 0 ? (
            <>
              <Container>
                {(width, height) => (
                  <ResponsiveContainer>
                    <LineChart
                      width={width}
                      height={height}
                      data={visibleChartData}
                      margin={{
                        top: showsTodayReferenceLine ? 32 : 10,
                        right: 10,
                        left: 5 + yAxisLeftPadding,
                        bottom: 10,
                      }}
                    >
                      <defs>
                        <linearGradient
                          id="balance-forecast-line-gradient"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          {zeroCrossingGradientOffset == null ? (
                            <stop
                              offset="0%"
                              stopColor={
                                hasNegativeBalance
                                  ? theme.reportsNumberNegative
                                  : theme.reportsChartFill
                              }
                            />
                          ) : (
                            <>
                              <stop
                                offset={`${zeroCrossingGradientOffset}%`}
                                stopColor={theme.reportsChartFill}
                              />
                              <stop
                                offset={`${zeroCrossingGradientOffset}%`}
                                stopColor={theme.reportsNumberNegative}
                              />
                            </>
                          )}
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: theme.pageText }}
                        tickLine={{ stroke: theme.pageText }}
                        interval={
                          activeSeries
                            ? 'preserveStartEnd'
                            : granularity === 'Daily'
                              ? Math.ceil(visibleChartData.length / 10)
                              : visibleChartData.length > 24
                                ? 'preserveStartEnd'
                                : 0
                        }
                        tickFormatter={value => {
                          if (granularity === 'Daily') {
                            return d.format(
                              monthUtils.parseDate(value),
                              'MMM d',
                            );
                          }
                          return value;
                        }}
                      />
                      <YAxis
                        // if hasNegativeBalance, the builtin behavior of recharts (allowDataOverflow = false), prevents data from being hidden "under" the axis
                        // also explicitly stated for future contributors
                        domain={[
                          yAxisBase === 'Zero-Based' ? 0 : 'auto',
                          'auto',
                        ]} //
                        allowDataOverflow={false}
                        tickFormatter={formatYTick}
                        tick={{ fill: theme.pageText }}
                        tickLine={{ stroke: theme.pageText }}
                        tickSize={0}
                      />
                      <Tooltip
                        isAnimationActive={false}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            if (activeSeries) {
                              return (
                                <ForecastSeriesTooltip
                                  date={payload[0].payload.date}
                                  lines={comparison.lines}
                                />
                              );
                            }
                            return (
                              <div
                                style={{
                                  zIndex: 1000,
                                  pointerEvents: 'none',
                                  borderRadius: 2,
                                  // oxlint-disable-next-line actual/no-color-literals
                                  boxShadow: '0 1px 6px rgba(0, 0, 0, .20)',
                                  backgroundColor: theme.menuBackground,
                                  color: theme.menuItemText,
                                  padding: 10,
                                }}
                              >
                                <div style={{ marginBottom: 5 }}>
                                  <strong>{payload[0].payload.date}</strong>
                                </div>
                                <div>
                                  {format(
                                    payload[0].value as number,
                                    'financial',
                                  )}
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      {showsTodayReferenceLine && (
                        <ReferenceLine
                          x={todayReferenceDate}
                          ifOverflow="visible"
                          stroke={theme.reportsBlue}
                          strokeDasharray="4 4"
                          label={{
                            value: todayReferenceLabel,
                            fill: theme.reportsLabel,
                            fontSize: 12,
                            position: 'top',
                            textAnchor:
                              todayReferenceIndex >
                              (visibleChartData.length - 1) / 2
                                ? 'end'
                                : 'start',
                            offset: 8,
                          }}
                        />
                      )}
                      {hasNegativeBalance && (
                        <ReferenceLine y={0} stroke={theme.pageTextSubdued} />
                      )}
                      {activeSeries ? (
                        comparison.lines.map((line, index) => (
                          <Line
                            key={line.id}
                            name={line.name}
                            dataKey={line.dataKey}
                            type="monotone"
                            {...getForecastSeriesStyle(index)}
                            strokeWidth={2}
                            dot={false}
                            activeDot={{ r: 6 }}
                            isAnimationActive={false}
                            opacity={isUpdatingForecast ? 0.45 : 1}
                          />
                        ))
                      ) : (
                        <Line
                          type="monotone"
                          dataKey="balance"
                          stroke="url(#balance-forecast-line-gradient)"
                          strokeWidth={2}
                          dot={false}
                          activeDot={{ r: 6 }}
                          opacity={isUpdatingForecast ? 0.45 : 1}
                        />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </Container>
              <div
                style={{
                  marginTop: 12,
                  fontSize: 12,
                  color: theme.pageTextLight,
                }}
              >
                {activeSeries ? (
                  <Trans>
                    Each line includes its own matching transactions and
                    upcoming schedules. Lines are not added together.
                  </Trans>
                ) : isTrackingBudgetForecast ? (
                  <Trans>
                    Tracking budget forecast uses on-budget balance plus monthly
                    budgeted income minus budgeted expenses.
                  </Trans>
                ) : scheduledOccurrenceCount === 0 ? (
                  <Trans>
                    This range shows posted transactions only; no scheduled
                    occurrences fall in it.
                  </Trans>
                ) : (
                  <Trans count={scheduledOccurrenceCount}>
                    {{ count: scheduledOccurrenceCount }} scheduled transactions
                    included in this date range
                  </Trans>
                )}
                {isUpdatingForecast ? (
                  <>
                    {' '}
                    <Trans>Updating...</Trans>
                  </>
                ) : null}
              </div>
              {!isTrackingBudgetForecast &&
                !activeSeries &&
                normalizedForecastData && (
                  <BalanceForecastContributors
                    forecast={normalizedForecastData}
                    start={chartRange.start}
                    end={chartRange.end}
                    granularity={granularity}
                    isUpdating={isUpdatingForecast}
                    showsNominalBreakdown={activeInflation !== undefined}
                  />
                )}
            </>
          ) : (
            <div
              style={{
                flex: 1,
                justifyContent: 'center',
                alignItems: 'center',
                display: 'flex',
                minHeight: 200,
              }}
            >
              <div style={{ color: theme.pageTextLight }}>
                <Trans>
                  No transactions are included in this report. Adjust your
                  filters, accounts, or date range to see a balance projection.
                </Trans>
              </div>
            </div>
          )}
        </div>

        {!errorMessage && !isTrackingBudgetForecast && (
          <div
            style={{ marginTop: 20, fontSize: 12, color: theme.pageTextLight }}
          >
            {activeSeries ? (
              <Trans>
                Transaction filters show a running total of matches, not
                necessarily an account balance. Transfers between selected
                accounts offset each other when both sides match.
              </Trans>
            ) : hasFilters ? (
              <Trans>
                This forecast shows the running total of matching posted
                transactions, plus upcoming scheduled transactions in the
                future.
              </Trans>
            ) : (
              <Trans>
                This forecast shows your running balance from posted
                transactions, plus upcoming scheduled transactions in the
                future.
              </Trans>
            )}
          </div>
        )}
      </View>
    </Page>
  );
}
