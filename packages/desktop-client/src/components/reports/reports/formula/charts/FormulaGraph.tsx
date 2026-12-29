import { theme } from '@actual-app/components/theme';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useRechartsAnimation } from '#components/reports/chart-theme';
import type { ReportDataset } from '#components/reports/reports/formula/calculations/formulaPreview';

import { FormulaLegend } from './FormulaLegend';
import { formatValue, sharedUnit } from './formulaUnits';

export type FormulaChartType = 'line' | 'points' | 'area' | 'bar';

type Plot = {
  showPoints?: boolean;
  unit?: string;
  key: string;
  name: string;
  visible: boolean;
  color: string;
  chartType: FormulaChartType;
  dataset?: ReportDataset;
};
type Props = {
  compact: boolean;
  plots: Plot[];
  showLegend: boolean;
  showGrid: boolean;
  stack: boolean;
  number: Intl.NumberFormat;
};

export function FormulaGraph({
  compact,
  plots,
  showLegend,
  showGrid,
  stack,
  number,
}: Props) {
  const animation = useRechartsAnimation();
  const visible = plots.filter(plot => plot.visible);
  const dataset = visible.find(plot =>
    plot.dataset?.rows.some(row => row.result.value !== null),
  )?.dataset;
  const points = dataset?.rows.map(({ group }, i) => ({
    label: group.label,
    ...Object.fromEntries(
      visible.map(plot => [
        plot.key,
        plot.dataset?.rows[i]?.result.value ?? null,
      ]),
    ),
  }));
  const negative = visible.some(plot =>
    plot.dataset?.rows.some(row => (row.result.value ?? 0) < 0),
  );
  if (!dataset) return null;

  const unit = sharedUnit(visible);
  const title = visible.length === 1 ? visible[0].name : undefined;
  const legend = visible.map(plot =>
    plot.unit && !unit
      ? { ...plot, name: plot.name + ' (' + plot.unit + ')' }
      : plot,
  );
  const layers = { bar: 0, area: 1, line: 2, points: 3 };
  const ordered = visible
    .slice()
    .sort((a, b) => layers[a.chartType] - layers[b.chartType]);
  return (
    <>
      {showLegend && !title && <FormulaLegend plots={legend} />}
      <div
        style={{
          height: compact ? undefined : 220,
          flex: compact ? 1 : undefined,
          minHeight: 170,
          margin: '12px 0',
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            stackOffset="sign"
            data={points}
            margin={{ top: 10, right: 24, left: title ? 24 : 0 }}
          >
            {showGrid && (
              <CartesianGrid vertical={false} stroke={theme.tableBorder} />
            )}
            <XAxis dataKey="label" stroke={theme.pageText} minTickGap={20} />
            <YAxis
              width="auto"
              stroke={theme.pageText}
              tickFormatter={value => formatValue(number, value, unit)}
              label={
                title
                  ? {
                      value: title,
                      angle: -90,
                      position: 'left',
                      fill: theme.pageText,
                      style: { textAnchor: 'middle' },
                    }
                  : undefined
              }
            />
            <Tooltip
              isAnimationActive={false}
              contentStyle={{
                background: theme.menuBackground,
                borderColor: theme.tableBorder,
                color: theme.menuItemText,
              }}
              itemStyle={{ color: theme.menuItemText }}
              formatter={(value, _name, item) =>
                formatValue(
                  number,
                  Number(value),
                  visible.find(plot => plot.key === item.dataKey)?.unit,
                )
              }
            />
            {negative && <ReferenceLine y={0} stroke={theme.pageTextLight} />}
            {ordered.map(
              ({ key, name, color, chartType, showPoints = true }) => {
                const props = {
                  dataKey: key,
                  name,
                  ...animation,
                };
                if (chartType === 'bar') {
                  return (
                    <Bar
                      key={key}
                      {...props}
                      stackId={stack ? 'bars' : undefined}
                      fill={color}
                      maxBarSize={56}
                    />
                  );
                }
                const curve = {
                  ...props,
                  stroke: color,
                  strokeWidth: 2,
                  dot: showPoints ? { r: 3 } : false,
                  connectNulls: false,
                };
                if (chartType === 'area') {
                  return (
                    <Area
                      key={key}
                      {...curve}
                      baseValue={0}
                      fill={color}
                      fillOpacity={0.22}
                    />
                  );
                }
                if (chartType === 'points') {
                  return (
                    <Line
                      key={key}
                      {...curve}
                      strokeWidth={0}
                      dot={{ r: 4, fill: color }}
                      activeDot={{ r: 5, fill: color }}
                    />
                  );
                }
                return <Line key={key} {...curve} />;
              },
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
