import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { SvgCheveronRight } from '@actual-app/components/icons/v1';
import { Input } from '@actual-app/components/input';
import { Select } from '@actual-app/components/select';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as months from '@actual-app/core/shared/months';
import type {
  FormulaReportWidget,
  FormulaReportPlot as PlotOptions,
  TimeFrame,
} from '@actual-app/core/types/models';

import { EditablePageHeaderTitle } from '#components/EditablePageHeaderTitle';
import { FinancialText } from '#components/FinancialText';
import { FormulaEditor } from '#components/formula/FormulaEditor';
import { QueryManager } from '#components/formula/QueryManager';
import type { QueryConfig } from '#components/formula/QueryManager';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MobilePageHeader, Page, PageHeader } from '#components/Page';
import { Header } from '#components/reports/Header';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { useDashboardWidget } from '#hooks/useDashboardWidget';
import { useNavigate } from '#hooks/useNavigate';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import { useUpdateDashboardWidgetMutation } from '#reports/mutations';

import { earlierCalculations } from './calculations/formulaAssignments';
import type { Grouping } from './calculations/formulaPreview';
import { FormulaChartPicker } from './charts/FormulaChartPicker';
import type { ChartView } from './charts/FormulaChartPicker';
import type { FormulaChartType } from './charts/FormulaGraph';
import { FormulaReportChart } from './charts/FormulaReportChart';
import { assignAxis, hasValidAxes } from './charts/formulaScatter';
import { formatValue } from './charts/formulaUnits';
import { defaultGraphSettings } from './defaultFormulaReport';
import { useFormulaReport } from './useFormulaReport';

export function FormulaReport() {
  const { id } = useParams();
  const { data: widget, isLoading } = useDashboardWidget<FormulaReportWidget>({
    id,
    type: 'formula-report',
  });
  if (isLoading) return <LoadingIndicator />;
  if (!widget) return <Navigate to="/reports" replace />;
  return <FormulaReportContent key={widget.id} widget={widget} />;
}

function FormulaReportContent({ widget }: { widget: FormulaReportWidget }) {
  const navigate = useNavigate();
  const loaded = widget.meta;
  const { isNarrowWidth } = useResponsive();
  const mutation = useUpdateDashboardWidgetMutation();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [source, setSource] = useState(loaded.source);
  const [draft, setDraft] = useState(loaded.source);
  const visualization = loaded.visualization;
  const [options, setOptions] = useState(visualization?.plots ?? {});
  const [shareId, setSelected] = useState(visualization?.shareId ?? '');
  const [requestedView, setView] = useState<ChartView>(
    visualization?.view ?? 'combined',
  );
  const [axes, setAxes] = useState<{ x?: string; y?: string }>(
    visualization?.axes ?? {},
  );
  const [expanded, setExpanded] = useState<string>();
  const [settings, setSettings] = useState({
    ...defaultGraphSettings,
    ...visualization?.settings,
  });
  const [grouping, setGrouping] = useState<Grouping>(loaded.grouping);
  const [firstDayOfWeekIdx] = useSyncedPref('firstDayOfWeekIdx');
  const [timeFrame, setRange] = useState<TimeFrame>(loaded.timeFrame);
  const [queries, setQueries] = useState<Record<string, QueryConfig>>(
    loaded.queries,
  );
  useEffect(() => {
    const timer = setTimeout(() => setSource(draft), 300);
    return () => clearTimeout(timer);
  }, [draft]);

  const config = {
    name: loaded.name,
    source,
    queries,
    grouping,
    timeFrame,
    visualization: {
      view: requestedView,
      axes,
      settings,
      shareId,
      plots: options,
    },
  };
  const result = useFormulaReport(config);
  const {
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
    number,
    isFetching,
    budgetFormula,
    message,
  } = result;
  function update(patch: Partial<PlotOptions>, index: number) {
    const { id, visible, label, unit, showPoints, chartTypes } = series[index];
    setOptions(previous => ({
      ...previous,
      [id]: { visible, label, unit, showPoints, chartTypes, ...patch },
    }));
  }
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
  const issue = draft === source ? result.issue : null;
  const errorLine =
    issue && 'line' in issue && typeof issue.line === 'number'
      ? issue.line
      : undefined;
  const inputs =
    preview?.columns.filter(column => column.source !== 'formula') ?? [];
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

  function graphSetting(key: keyof typeof settings, label: string) {
    return (
      <label style={labelStyle}>
        <input
          type="checkbox"
          checked={settings[key]}
          onChange={() =>
            setSettings(previous => ({ ...previous, [key]: !previous[key] }))
          }
        />
        {label}
      </label>
    );
  }

  function unitField(index: number) {
    const { id, name, unit } = series[index];
    return (
      <label htmlFor={'unit-' + id} style={labelStyle}>
        <Trans>Unit</Trans>
        <Input
          id={'unit-' + id}
          aria-label={t('Unit for {{name}}', { name })}
          value={unit ?? ''}
          onChange={event => update({ unit: event.target.value }, index)}
          style={{ width: 60 }}
        />
      </label>
    );
  }

  function save() {
    const meta = {
      ...config,
      visualization: {
        ...config.visualization,
        view,
        plots: Object.fromEntries(
          series.map(({ id, visible, label, unit, showPoints, chartTypes }) => [
            id,
            { visible, label, unit, showPoints, chartTypes },
          ]),
        ),
      },
    };
    mutation.mutate(
      { widget: { id: widget.id, meta } },
      {
        onSuccess: () =>
          dispatch(
            addNotification({
              notification: {
                type: 'message',
                message: t('Dashboard widget successfully saved.'),
              },
            }),
          ),
      },
    );
  }
  return (
    <Page
      header={
        isNarrowWidth ? (
          <MobilePageHeader
            title={loaded.name || t('Formula report')}
            leftContent={
              <MobileBackButton onPress={() => navigate('/reports')} />
            }
          />
        ) : (
          <PageHeader
            title={
              <EditablePageHeaderTitle
                title={loaded.name || t('Formula report')}
                onSave={name =>
                  mutation.mutate({
                    widget: { id: widget.id, meta: { ...loaded, name } },
                  })
                }
              />
            }
          />
        )
      }
      padding={0}
    >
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
        <Button
          variant="primary"
          isDisabled={
            mutation.isPending ||
            draft !== source ||
            Boolean(message) ||
            Boolean(issue) ||
            (view === 'scatter' && !hasValidAxes(axes, series))
          }
          onPress={save}
        >
          <Trans>Save widget</Trans>
        </Button>
      </Header>
      <View
        style={{
          flex: 1,
          flexDirection: isNarrowWidth ? 'column' : 'row',
          overflow: 'auto',
        }}
      >
        <View
          style={{
            flex: isNarrowWidth ? 'none' : 1,
            minWidth: 0,
            padding: isNarrowWidth ? 12 : 20,
            gap: 12,
          }}
        >
          <strong>
            <Trans>Calculations</Trans>
          </strong>
          <div style={{ flexShrink: 0 }}>
            <FormulaEditor
              mode="query"
              value={draft}
              onChange={setDraft}
              queries={queries}
              categoryBadges={categoryBadges}
              accounts={grouping === 'month' ? available : undefined}
              height="180px"
              report={{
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
            {share && series.length > 1 && (
              <label style={labelStyle} htmlFor="share-series">
                <Trans>Show series</Trans>
                <Select<string>
                  id="share-series"
                  value={series[selected].id}
                  options={series.map((item, i) => [item.id, choices[i]])}
                  onChange={setSelected}
                />
              </label>
            )}
          </div>
          <details style={{ flexShrink: 0 }}>
            <summary style={{ cursor: 'pointer' }}>
              <Trans>Graph settings</Trans>
            </summary>
            <div
              style={{
                ...labelStyle,
                gap: 16,
                flexWrap: 'wrap',
                padding: '8px 0 0 12px',
              }}
            >
              {!share && graphSetting('showGrid', t('Show gridlines'))}
              {!share &&
                (view === 'scatter' ||
                  plots.filter(plot => plot.visible).length > 1) &&
                graphSetting('showLegend', t('Show legend'))}
              {view === 'scatter' && graphSetting('guide', t('Show y = x'))}
              {view === 'combined' &&
                canStack &&
                graphSetting('stack', t('Stack bars'))}
              {share && graphSetting('showPercentages', t('Show percentages'))}
              {(share === 'pie' || share === 'donut') &&
                graphSetting('showCategoryLabels', t('Show category labels'))}
            </div>
          </details>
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
                  {plots.map((plot, i) => {
                    const { name, label, unit, showPoints, chartTypes } =
                      series[i];
                    const open = expanded === plot.id;
                    return (
                      <tbody key={plot.id}>
                        <tr>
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
                          )}
                          <td id={plot.key}>
                            <Button
                              variant="bare"
                              aria-expanded={open}
                              aria-label={t('Settings for {{name}}', {
                                name,
                              })}
                              onPress={() =>
                                setExpanded(open ? undefined : plot.id)
                              }
                              style={{
                                gap: 4,
                                paddingInline: 2,
                                overflowWrap: 'anywhere',
                                whiteSpace: 'normal',
                                textAlign: 'left',
                              }}
                            >
                              <SvgCheveronRight
                                width={14}
                                height={14}
                                style={{
                                  flexShrink: 0,
                                  transform: open ? 'rotate(90deg)' : undefined,
                                }}
                              />
                              <span>
                                {name}
                                {unit && ' (' + unit + ')'}
                              </span>
                            </Button>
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
                              style={{ width: '100%', minWidth: 90 }}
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
                        {open && (
                          <tr>
                            <td
                              aria-hidden="true"
                              colSpan={view === 'scatter' ? 2 : 1}
                            />
                            <td colSpan={view === 'combined' ? 3 : 2}>
                              <div
                                style={{
                                  ...labelStyle,
                                  flexWrap: 'wrap',
                                  gap: 16,
                                  padding: '0 0 6px 20px',
                                }}
                              >
                                {unitField(i)}
                                {view === 'combined' &&
                                  (plot.chartType === 'line' ||
                                    plot.chartType === 'area') && (
                                    <label style={labelStyle}>
                                      <input
                                        type="checkbox"
                                        checked={showPoints ?? true}
                                        onChange={event =>
                                          update(
                                            {
                                              showPoints: event.target.checked,
                                            },
                                            i,
                                          )
                                        }
                                      />
                                      <Trans>Show data points</Trans>
                                    </label>
                                  )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    );
                  })}
                </table>
              </div>
            </details>
          )}
          {(isFetching || report.isFetching) && <Trans>Loading…</Trans>}
          <div style={{ overflow: 'auto', background: theme.tableBackground }}>
            <FormulaReportChart result={result} />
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
                          overflowWrap: 'anywhere',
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
                                : formatValue(number, result.value, plot.unit)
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
            width: isNarrowWidth ? '100%' : 420,
            flexShrink: 0,
            borderLeft: `1px solid ${theme.tableBorder}`,
          }}
        >
          <div style={{ flexShrink: 0 }}>
            <QueryManager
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
                  <code>QUERY("expenses", -1)</code> for last month.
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
                  A partial month can make spending look low compared with a
                  full month. A percentage change from zero is undefined.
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
