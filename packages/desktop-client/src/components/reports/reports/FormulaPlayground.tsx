import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Input } from '@actual-app/components/input';
import { Select } from '@actual-app/components/select';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import { setCachedUserPreferences } from '@actual-app/core/shared/formulas/customFunctions';
import * as months from '@actual-app/core/shared/months';
import type { TimeFrame } from '@actual-app/core/types/models';
import { useQuery } from '@tanstack/react-query';
import { startOfTomorrow } from 'date-fns';

import { FinancialText } from '#components/FinancialText';
import { FormulaEditor } from '#components/formula/FormulaEditor';
import {
  calculateDateRangeBoundMonths,
  QueryManager,
} from '#components/formula/QueryManager';
import type { QueryConfig } from '#components/formula/QueryManager';
import {
  normalizeQueryTimeFrameEnd,
  normalizeQueryTimeFrameStart,
} from '#components/formula/queryTimeFrame';
import { Page, PageHeader } from '#components/Page';
import { getColorScale } from '#components/reports/chart-theme';
import { FormulaChartPicker } from '#components/reports/graphs/FormulaChartPicker';
import type { ChartView } from '#components/reports/graphs/FormulaChartPicker';
import { FormulaGraph } from '#components/reports/graphs/FormulaGraph';
import type { FormulaChartType } from '#components/reports/graphs/FormulaGraph';
import { FormulaScatterGraph } from '#components/reports/graphs/FormulaScatterGraph';
import { FormulaShareGraph } from '#components/reports/graphs/FormulaShareGraph';
import { Header } from '#components/reports/Header';
import { calculateTimeRange } from '#components/reports/reportRanges';
import {
  earlierCalculations,
  parseAssignments,
} from '#components/reports/spreadsheets/formulaAssignments';
import { loadBalanceHistory } from '#components/reports/spreadsheets/formulaBalances';
import {
  cashFlowExample,
  formulaExamples,
} from '#components/reports/spreadsheets/formulaExamples';
import type { FormulaExample } from '#components/reports/spreadsheets/formulaExamples';
import {
  balanceRequest,
  categoryRows,
  evaluateBudgetPreview,
  loadPreviewData,
  previewBounds,
} from '#components/reports/spreadsheets/formulaPreview';
import type { Grouping } from '#components/reports/spreadsheets/formulaPreview';
import { assignAxis } from '#components/reports/spreadsheets/formulaScatter';
import { useAccounts } from '#hooks/useAccounts';
import { useCategories } from '#hooks/useCategories';
import { useFormulaChartEntrance } from '#hooks/useFormulaChartEntrance';
import { useLanguage } from '#hooks/useLocale';
import { useSyncedPref } from '#hooks/useSyncedPref';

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
type PlotOptions = {
  label?: string;
  visible: boolean;
  chartTypes: Record<Grouping, FormulaChartType>;
};
function exampleOptions(example: FormulaExample) {
  const options = new Map<string, PlotOptions>();
  for (const [name, type] of Object.entries(example.plots ?? {})) {
    options.set(name.toUpperCase(), {
      visible: type !== false,
      chartTypes: {
        month: type || 'line',
        category: 'bar',
        categoryGroup: 'bar',
      },
    });
  }
  return options;
}

export function FormulaPlayground() {
  const { t } = useTranslation();
  const language = useLanguage();
  const { data: categories } = useCategories();
  const [loaded, setLoaded] = useState(() => cashFlowExample(t));
  const [source, setSource] = useState(loaded.source);
  const [draft, setDraft] = useState(loaded.source);
  const { assignments, error: parseError } = readCalculations(source, t);
  const expression = assignments.map(item => item.expression).join('\n');
  const [options, setOptions] = useState(() => exampleOptions(loaded));
  const series = assignments.map(({ name }) => ({
    id: name.toUpperCase(),
    name,
    ...(options.get(name.toUpperCase()) ?? {
      visible: true,
      chartTypes: {
        month: 'line',
        category: 'bar',
        categoryGroup: 'bar',
      } satisfies PlotOptions['chartTypes'],
    }),
  }));
  function update(patch: Partial<PlotOptions>, index: number) {
    const { name, visible, chartTypes, label } = series[index];
    setOptions(previous =>
      new Map(previous).set(name.toUpperCase(), {
        visible,
        chartTypes,
        label,
        ...patch,
      }),
    );
  }
  const [shareId, setSelected] = useState('');
  const selected = Math.max(
    0,
    series.findIndex(item => item.id === shareId),
  );
  const [requestedView, setView] = useState<ChartView>('combined');
  const view =
    requestedView === 'scatter' && series.length < 2
      ? 'combined'
      : requestedView;
  const share = view === 'combined' || view === 'scatter' ? undefined : view;
  const [axes, setAxes] = useState<{ x?: string; y?: string }>({});
  const [guide, setGuide] = useState(false);
  const [stack, setStack] = useState(false);
  const colors = getColorScale('qualitative');
  const choices = series.map(item => item.label?.trim() || item.name);
  const [grouping, setGrouping] = useState<Grouping>('month');
  const [firstDayOfWeekIdx] = useSyncedPref('firstDayOfWeekIdx');
  const { data: bounds } = useQuery({
    queryKey: ['formula-preview-bounds'],
    queryFn: async () => {
      const [first, last] = await Promise.all([
        send('get-earliest-transaction'),
        send('get-latest-transaction'),
      ]);
      return calculateDateRangeBoundMonths(first, last);
    },
  });
  const [range, setRange] = useState<TimeFrame>(loaded.range);
  // Re-evaluate live presets even when the unsaved playground stays open overnight.
  useEffect(() => {
    if (range.mode === 'static') return;
    const timer = setTimeout(() => {
      setRange(previous => {
        const [start, end, mode] = calculateTimeRange(
          previous,
          undefined,
          bounds?.latestTransactionDate,
        );
        return { start, end, mode };
      });
    }, startOfTomorrow().getTime() - Date.now());
    return () => clearTimeout(timer);
  }, [range, bounds]);
  const start = normalizeQueryTimeFrameStart(range.start);
  const end = normalizeQueryTimeFrameEnd(range.end);
  const earliest =
    bounds && bounds.earliestMonth < months.getMonth(start)
      ? bounds.earliestMonth
      : months.getMonth(start);
  const latest =
    bounds && bounds.latestMonth > months.getMonth(end)
      ? bounds.latestMonth
      : months.getMonth(end);
  const allMonths = months
    .rangeInclusive(earliest, latest)
    .reverse()
    .map(name => ({ name }));
  const accounts = useAccounts();
  const available = accounts.data
    ?.filter(account => !account.tombstone)
    .map(({ id, name }) => ({ id, name }));
  const exampleAccount = accounts.data?.find(
    account => !account.closed && !account.tombstone,
  );
  const exampleExpense = categories?.list.find(
    category => !category.hidden && !category.tombstone && !category.is_income,
  );
  const [budgetType = 'envelope'] = useSyncedPref('budgetType');
  const examples = formulaExamples(
    t,
    exampleAccount,
    available,
    budgetType === 'envelope' ? exampleExpense : undefined,
    categories?.list.filter(
      category => !category.hidden && !category.tombstone,
    ),
  );
  const [exampleVersion, setExampleVersion] = useState(0);
  const [queries, setQueries] = useState<Record<string, QueryConfig>>(
    loaded.queries,
  );
  useEffect(() => {
    const timer = setTimeout(() => setSource(draft), 300);
    return () => clearTimeout(timer);
  }, [draft]);
  const valid = Boolean(start && end && start <= end);
  const fetchRange = previewBounds(expression, grouping, start, end);
  const { data, error, isFetching, dataUpdatedAt } = useQuery({
    queryKey: ['formula-preview', queries, grouping, start, end, fetchRange],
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
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 6 });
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
  const entrance = useFormulaChartEntrance(exampleVersion, view, report.data);
  const reports = report.data ?? [];
  const preview = reports[selected];
  const issue = draft === source ? (parseError ?? report.error) : null;
  const errorLine =
    issue && 'line' in issue && typeof issue.line === 'number'
      ? issue.line
      : undefined;
  const inputs =
    preview?.columns.filter(column => column.source !== 'formula') ?? [];
  const plots = series.map((item, i) => ({
    id: item.id,
    key: 'series' + item.id,
    name: choices[i],
    color: colors[i % colors.length],
    chartType: item.chartTypes[grouping],
    visible: item.visible,
    dataset: reports[i],
  }));
  const canStack =
    plots.filter(plot => plot.visible && plot.chartType === 'bar').length > 1;
  const message = !valid ? t('Choose a valid date range.') : error?.message;
  const groupNames = new Map(
    categories?.grouped.map(group => [group.id, group.name]),
  );
  const categoryBadges = Object.fromEntries(
    (categories?.list ?? [])
      .filter(category => !category.hidden && !category.tombstone)
      .map(category => [
        category.id,
        [groupNames.get(category.group), category.name]
          .filter(Boolean)
          .join(' → '),
      ]),
  );
  const multipleCategories = grouping !== 'month' && series.length > 1;
  const parents = new Map<string, { id: string; name: string }>();
  if (grouping === 'category') {
    for (const group of categories?.grouped ?? []) {
      for (const category of group.categories ?? []) {
        parents.set(category.id, { id: group.id, name: group.name });
      }
    }
  }
  const labelStyle = { display: 'flex', alignItems: 'center', gap: 8 };
  const noteStyle = {
    padding: '12px 14px',
    background: theme.tableBackground,
    border: '1px solid ' + theme.tableBorder,
    borderRadius: 6,
    overflowWrap: 'anywhere',
    lineHeight: 1.45,
    flexShrink: 0,
  } as const;
  const cell = {
    padding: '8px 12px',
    borderBottom: `1px solid ${theme.tableBorder}`,
    whiteSpace: 'nowrap' as const,
  };
  return (
    <Page header={<PageHeader title={t('Formula playground')} />} padding={0}>
      <Header
        {...range}
        show1Month
        granularities={['month', 'day']}
        firstDayOfWeekIdx={firstDayOfWeekIdx}
        earliestTransaction={bounds?.earliestTransactionDate ?? start}
        latestTransaction={bounds?.latestTransactionDate ?? end}
        allMonths={allMonths}
        onChangeDates={(start, end, mode) => setRange({ start, end, mode })}
        inlineContent={
          <label style={labelStyle} htmlFor="preview-group">
            <Trans>Group by</Trans>
            <Select<Grouping>
              id="preview-group"
              value={grouping}
              onChange={value => {
                setGrouping(value);
                setView('combined');
              }}
              options={[
                ['month', t('Month')],
                ['category', t('Category')],
                ['categoryGroup', t('Category group')],
              ]}
            />
          </label>
        }
      >
        <Select<number>
          value={-1}
          defaultLabel={t('Load example')}
          options={examples.map(({ label }, index) => [index, label])}
          onChange={index => {
            const example = examples[index];
            setLoaded(example);
            setRange(example.range);
            setGrouping(example.grouping);
            setQueries(example.queries);
            setView(
              example.axes
                ? 'scatter'
                : example.treemap
                  ? 'treemap'
                  : 'combined',
            );
            setGuide(Boolean(example.axes));
            setAxes(
              example.axes
                ? {
                    x: example.axes[0].toUpperCase(),
                    y: example.axes[1].toUpperCase(),
                  }
                : {},
            );
            setDraft(example.source);
            setSource(example.source);
            setOptions(exampleOptions(example));
            setSelected(example.treemap?.toUpperCase() ?? '');
            setStack(false);
            // Query items keep local filter state, including edits to the same example.
            setExampleVersion(version => version + 1);
          }}
        />
      </Header>
      <View style={{ flex: 1, flexDirection: 'row', overflow: 'auto' }}>
        <View style={{ flex: 1, minWidth: 380, padding: 20, gap: 12 }}>
          <div
            style={{
              ...labelStyle,
              justifyContent: 'space-between',
              flexWrap: 'wrap',
            }}
          >
            <strong>
              <Trans>Calculations</Trans>
            </strong>
            <span style={{ color: theme.pageTextLight }}>
              <Trans>Playground changes are not saved.</Trans>
            </span>
          </div>
          <div style={{ flexShrink: 0 }}>
            <FormulaEditor
              key={exampleVersion}
              mode="query"
              value={draft}
              onChange={setDraft}
              queries={queries}
              categoryBadges={categoryBadges}
              accounts={grouping === 'month' ? available : undefined}
              height="180px"
              playground={{
                monthly: grouping === 'month',
                namesBefore: earlierCalculations,
              }}
              errorLine={errorLine}
            />
          </div>
          {issue && (
            <div role="alert" style={{ color: theme.errorText }}>
              {issue.message}
            </div>
          )}
          {budgetFormula && (
            <Trans>
              Budget queries use whole months and category filters only. Other
              transaction filters apply to QUERY and QUERY_COUNT.
            </Trans>
          )}
          {message && (
            <div role="alert" style={{ color: theme.errorText }}>
              {message}
            </div>
          )}
          <div style={{ ...labelStyle, flexWrap: 'wrap' }}>
            <strong>
              <Trans>Visualization</Trans>
            </strong>
            <FormulaChartPicker
              value={view}
              hasPair={series.length > 1}
              categorical={grouping !== 'month'}
              onChange={next => {
                if (next === 'scatter' && !axes.x && !axes.y) {
                  setAxes({ x: series[0].id, y: series[1].id });
                }
                setView(next);
              }}
            />
            {view === 'scatter' ? (
              <label style={labelStyle}>
                <input
                  type="checkbox"
                  checked={guide}
                  onChange={() => setGuide(!guide)}
                />
                <Trans>Show y = x</Trans>
              </label>
            ) : share ? (
              multipleCategories ? (
                <label style={labelStyle} htmlFor="share-series">
                  <Trans>Show series</Trans>
                  <Select<string>
                    id="share-series"
                    value={series[selected].id}
                    options={series.map((item, i) => [item.id, choices[i]])}
                    onChange={setSelected}
                  />
                </label>
              ) : (
                choices[selected]
              )
            ) : null}
            {view === 'combined' && canStack && (
              <label style={labelStyle}>
                <input
                  type="checkbox"
                  checked={stack}
                  onChange={() => setStack(!stack)}
                />
                <Trans>Stack bars</Trans>
              </label>
            )}
          </div>
          {!share && plots.length > 0 && (
            <details open style={{ flexShrink: 0 }}>
              <summary style={{ cursor: 'pointer', paddingBottom: 6 }}>
                <Trans>Plot settings</Trans>
              </summary>
              <div style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    borderSpacing: '8px 4px',
                  }}
                >
                  <thead>
                    <tr>
                      {view === 'scatter' ? (
                        <>
                          <th>
                            <Trans>X</Trans>
                          </th>
                          <th>
                            <Trans>Y</Trans>
                          </th>
                        </>
                      ) : (
                        <th>
                          <Trans>Plot</Trans>
                        </th>
                      )}
                      <th>
                        <Trans>Calculation</Trans>
                      </th>
                      <th>
                        <Trans>Display name</Trans>
                      </th>
                      {view === 'combined' && (
                        <th id="plot-type">
                          <Trans>Type</Trans>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {plots.map((plot, i) => {
                      const { name, label, chartTypes } = series[i];
                      return (
                        <tr key={plot.key}>
                          {view === 'scatter' ? (
                            (['x', 'y'] as const).map(axis => (
                              <td key={axis}>
                                <input
                                  type="radio"
                                  name={'scatter-' + axis}
                                  aria-label={
                                    axis === 'x'
                                      ? t('X axis for {{name}}', { name })
                                      : t('Y axis for {{name}}', { name })
                                  }
                                  checked={axes[axis] === plot.id}
                                  onChange={() =>
                                    setAxes(assignAxis(axes, axis, plot.id))
                                  }
                                />
                              </td>
                            ))
                          ) : (
                            <td>
                              <input
                                aria-label={t('Plot {{name}}', { name })}
                                type="checkbox"
                                checked={plot.visible}
                                style={{ accentColor: plot.color }}
                                onChange={() =>
                                  update({ visible: !plot.visible }, i)
                                }
                              />
                            </td>
                          )}{' '}
                          <td
                            id={plot.key}
                            style={{ overflowWrap: 'anywhere' }}
                          >
                            {name}
                          </td>
                          <td>
                            <Input
                              aria-label={t('Display name for {{name}}', {
                                name,
                              })}
                              value={label ?? ''}
                              placeholder={name}
                              onChange={event =>
                                update({ label: event.target.value }, i)
                              }
                              style={{ width: '100%', minWidth: 100 }}
                            />
                          </td>
                          {view === 'combined' && (
                            <td>
                              <Select<FormulaChartType>
                                aria-labelledby={'plot-type ' + plot.key}
                                value={plot.chartType}
                                options={[
                                  ['line', t('Line')],
                                  ['points', t('Points')],
                                  ['area', t('Area')],
                                  ['bar', t('Bar')],
                                ]}
                                onChange={type =>
                                  update(
                                    {
                                      chartTypes: {
                                        ...chartTypes,
                                        [grouping]: type,
                                      },
                                    },
                                    i,
                                  )
                                }
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {(isFetching || report.isFetching) && <Trans>Loading…</Trans>}
          <div style={{ overflow: 'auto', background: theme.tableBackground }}>
            {view === 'scatter' && series.length > 1 && (
              <FormulaScatterGraph
                entrance={entrance}
                x={plots.find(plot => plot.id === axes.x)}
                y={plots.find(plot => plot.id === axes.y)}
                guide={guide}
                number={number}
              />
            )}
            {share && preview && (
              <FormulaShareGraph
                entrance={entrance}
                dataset={preview}
                parents={parents}
                type={share}
                number={number}
              />
            )}
            <FormulaGraph
              entrance={entrance}
              plots={view === 'combined' ? plots : []}
              stack={stack && canStack}
              number={number}
            />
            {preview && (
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  textAlign: 'right',
                }}
              >
                <thead
                  style={{
                    position: 'sticky',
                    top: 0,
                    background: theme.pageBackground,
                  }}
                >
                  <tr>
                    {inputs.map(column => (
                      <th
                        key={column.id}
                        style={{
                          ...cell,
                          whiteSpace: 'normal',
                          textAlign:
                            column.source === 'group' ? 'left' : 'right',
                        }}
                      >
                        {column.source === 'query' &&
                        column.aggregation === 'sum' &&
                        !column.offset
                          ? `QUERY("${column.query}")`
                          : column.label}
                      </th>
                    ))}
                    {plots.map((plot, i) => (
                      <th key={plot.key} style={cell}>
                        {series[i].name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, index) => (
                    <tr key={row.group.key ?? 'uncategorized'}>
                      {inputs.map(column => {
                        if (column.source === 'group') {
                          return (
                            <td
                              key={column.id}
                              style={{ ...cell, textAlign: 'left' }}
                            >
                              {row.group.label}
                            </td>
                          );
                        }
                        return (
                          <FinancialText as="td" key={column.id} style={cell}>
                            {number.format(row.inputs[column.id])}
                          </FinancialText>
                        );
                      })}
                      {plots.map(plot => {
                        const result = plot.dataset?.rows[index]?.result;
                        return (
                          <FinancialText
                            as="td"
                            key={plot.key}
                            style={{
                              ...cell,
                              fontWeight: 600,
                              color: result?.error
                                ? theme.errorText
                                : theme.pageText,
                            }}
                          >
                            {result
                              ? result.error
                                ? result.error.message
                                : number.format(result.value)
                              : '—'}
                          </FinancialText>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </View>
        <View
          style={{
            overflowY: 'auto',
            width: 420,
            borderLeft: `1px solid ${theme.tableBorder}`,
          }}
        >
          <aside style={{ ...noteStyle, margin: '20px 20px 0' }}>
            <strong>
              {t('Demo example — {{example}}', { example: loaded.label })}
            </strong>
            <p style={{ margin: '6px 0 0' }}>{loaded.hint}</p>
          </aside>
          <div style={{ flexShrink: 0 }}>
            <QueryManager
              key={exampleVersion}
              sharedDates
              queries={queries}
              onQueriesChange={setQueries}
            />
          </div>
          <aside style={{ ...noteStyle, margin: 'auto 20px 20px' }}>
            <strong>
              <Trans>Quick reference</Trans>
            </strong>
            <ul
              style={{
                margin: '6px 0 0',
                paddingLeft: 18,
                display: 'grid',
                gap: 4,
              }}
            >
              <li>
                <Trans>
                  Write one <code>name = formula</code> per line. Reuse earlier
                  names and add comments with <code>&#47;&#47;</code>.
                </Trans>
              </li>
              <li>
                <Trans>
                  <code>QUERY</code> sums matching amounts.{' '}
                  <code>QUERY_COUNT</code> counts transactions.
                </Trans>
              </li>
              <li>
                <Trans>
                  Group by month for <code>BALANCE_OF</code> and offsets. Try{' '}
                  <code>QUERY("inflows", -1)</code> for last month.
                </Trans>
              </li>
              <li>
                <Trans>
                  Uncheck Plot to hide a calculation from the chart while
                  keeping it in the table.
                </Trans>
              </li>
              <li>
                <Trans>
                  Scatter compares two calculations. Group by category or
                  category group for Pie, Donut and Treemap.
                </Trans>
              </li>
            </ul>
          </aside>
        </View>
      </View>
    </Page>
  );
}
