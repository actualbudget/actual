import { useTranslation } from 'react-i18next';

import { send } from '@actual-app/core/platform/client/connection';
import { setCachedUserPreferences } from '@actual-app/core/shared/formulas/customFunctions';
import * as months from '@actual-app/core/shared/months';
import type {
  FormulaReportWidget,
  FormulaReportPlot as PlotOptions,
} from '@actual-app/core/types/models';
import { useQuery } from '@tanstack/react-query';
import { startOfTomorrow } from 'date-fns';

import { calculateDateRangeBoundMonths } from '#components/formula/QueryManager';
import {
  normalizeQueryTimeFrameEnd,
  normalizeQueryTimeFrameStart,
} from '#components/formula/queryTimeFrame';
import { getColorScale } from '#components/reports/chart-theme';
import { calculateTimeRange } from '#components/reports/reportRanges';
import { useAccounts } from '#hooks/useAccounts';
import { useCategories } from '#hooks/useCategories';
import { useLanguage } from '#hooks/useLocale';
import { useSyncedPref } from '#hooks/useSyncedPref';

import { parseAssignments } from './calculations/formulaAssignments';
import { loadBalanceHistory } from './calculations/formulaBalances';
import {
  balanceRequest,
  categoryRows,
  evaluateBudgetPreview,
  loadPreviewData,
  previewBounds,
} from './calculations/formulaPreview';
import { defaultGraphSettings } from './defaultFormulaReport';

function readCalculations(
  source: string,
  t: Parameters<typeof parseAssignments>[1],
) {
  try {
    return { assignments: parseAssignments(source, t), error: null };
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    return { assignments: [], error };
  }
}

export function useFormulaReport(config: FormulaReportWidget['meta']) {
  const { source, queries, grouping, timeFrame, visualization } = config;
  const {
    view: requestedView = 'combined',
    shareId,
    plots: options = {},
    axes = {},
    settings,
  } = visualization ?? {};
  const { t } = useTranslation();
  const language = useLanguage();
  const { data: categories } = useCategories();
  const { assignments, error: parseError } = readCalculations(source, t);
  const expression = assignments.map(item => item.expression).join('\n');
  const series = assignments.map(({ name }) => {
    const id = name.toUpperCase();
    const saved = options[id];
    const plot: PlotOptions = {
      ...saved,
      visible: saved?.visible ?? true,
      chartTypes: {
        month: saved?.chartTypes?.month ?? 'line',
        category: saved?.chartTypes?.category ?? 'bar',
        categoryGroup: saved?.chartTypes?.categoryGroup ?? 'bar',
      },
    };
    return { id, name, ...plot };
  });
  const selected = Math.max(
    0,
    series.findIndex(item => item.id === shareId),
  );
  const view =
    requestedView === 'scatter' && series.length < 2
      ? 'combined'
      : requestedView;
  const share = view === 'combined' || view === 'scatter' ? undefined : view;
  const colors = getColorScale('qualitative');
  const choices = series.map(item => item.label?.trim() || item.name);
  const { data: bounds } = useQuery({
    queryKey: ['formula-report-bounds'],
    queryFn: async () => {
      const [first, last] = await Promise.all([
        send('get-earliest-transaction'),
        send('get-latest-transaction'),
      ]);
      return calculateDateRangeBoundMonths(first, last);
    },
  });

  // Refresh live date presets at local midnight even if the dashboard stays open.
  const latestDate = bounds?.latestTransactionDate;
  const resolveRange = () =>
    calculateTimeRange(timeFrame, undefined, latestDate);
  const {
    data: [rangeStart, rangeEnd, mode],
  } = useQuery({
    queryKey: ['formula-report-range', timeFrame, latestDate],
    queryFn: resolveRange,
    initialData: resolveRange,
    refetchInterval:
      timeFrame.mode === 'static'
        ? false
        : () => startOfTomorrow().getTime() - Date.now(),
  });
  const range = { start: rangeStart, end: rangeEnd, mode };
  const start = normalizeQueryTimeFrameStart(range.start);
  const end = normalizeQueryTimeFrameEnd(range.end);
  const accounts = useAccounts();
  const available = accounts.data
    ?.filter(account => !account.tombstone)
    .map(({ id, name }) => ({ id, name }));
  const [budgetType = 'envelope'] = useSyncedPref('budgetType');
  const valid = Boolean(start && end && start <= end);
  const fetchRange = previewBounds(expression, grouping, start, end);
  const { data, error, isFetching, dataUpdatedAt } = useQuery({
    queryKey: [
      'formula-report-inputs',
      queries,
      grouping,
      start,
      end,
      fetchRange,
    ],
    queryFn: () => loadPreviewData(queries, grouping, start, end, fetchRange),
    enabled: valid,
    retry: false,
    gcTime: 0,
  });
  const groups =
    grouping === 'month'
      ? valid
        ? months.rangeInclusive(start, end).map(key => ({ key, label: key }))
        : []
      : categoryRows(grouping, categories?.grouped ?? [], t);
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const budgetFormula = /\b(BUDGET_QUERY|QUERY_EXTRACT_\w+)\s*\(/i.test(
    expression,
  );
  const prefs = useQuery({
    queryKey: ['formula-preferences', language],
    queryFn: () =>
      send('formula-load-user-preferences', {
        selectedLocale: language,
        browserLocale: navigator.language,
      }),
  });

  const { names, through } = balanceRequest(expression, grouping, end);
  const report = useQuery({
    queryKey: [
      'formula-report',
      source,
      queries,
      grouping,
      groups,
      start,
      end,
      language,
      prefs.dataUpdatedAt,
      dataUpdatedAt,
      budgetType,
      names.length ? available : null,
    ],
    queryFn: async () => {
      if (
        budgetType !== 'envelope' &&
        /\bBUDGET_QUERY\s*\(/i.test(expression)
      ) {
        throw new Error(t('Budget queries require an envelope budget.'));
      }
      if (names.length && accounts.error) throw accounts.error;
      const history = names.length
        ? await loadBalanceHistory(names, available ?? [], end, through, t)
        : undefined;
      if (prefs.data) setCachedUserPreferences(prefs.data);
      return evaluateBudgetPreview(
        assignments,
        data ?? new Map(),
        grouping,
        groups,
        language,
        t,
        history,
        queries,
        start,
        end,
      );
    },
    enabled:
      valid &&
      !parseError &&
      !prefs.isPending &&
      Boolean(data) &&
      (!names.length || !accounts.isPending),
    retry: false,
    gcTime: 0,
  });
  const reports = report.data ?? [];
  const preview = reports[selected];
  const plots = series.map((item, i) => ({
    id: item.id,
    key: 'series' + item.id,
    name: choices[i],
    unit: item.unit?.trim(),
    showPoints: item.showPoints,
    color: colors[i % colors.length],
    chartType: item.chartTypes[grouping],
    visible: item.visible,
    dataset: reports[i],
  }));
  const canStack =
    plots.filter(plot => plot.visible && plot.chartType === 'bar').length > 1;
  const message = !valid ? t('Choose a valid date range.') : error?.message;
  const parents = new Map<string, { id: string; name: string }>();
  if (grouping === 'category') {
    for (const group of categories?.grouped ?? []) {
      for (const category of group.categories ?? []) {
        parents.set(category.id, { id: group.id, name: group.name });
      }
    }
  }

  return {
    range,
    start,
    end,
    bounds,
    categories,
    available,
    series,
    choices,
    selected,
    view,
    share,
    report,
    preview,
    plots,
    canStack,
    axes,
    settings: { ...defaultGraphSettings, ...settings },
    parents,
    number,
    isFetching,
    budgetFormula,
    message,
    issue: parseError ?? report.error,
  };
}
