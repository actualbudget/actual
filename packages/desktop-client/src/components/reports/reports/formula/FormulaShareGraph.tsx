import { Trans } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import { Pie, PieChart, ResponsiveContainer, Tooltip, Treemap } from 'recharts';
import type { PieLabelRenderProps, TreemapNode } from 'recharts';

import { FinancialText } from '#components/FinancialText';
import { getColorScale } from '#components/reports/chart-theme';
import { renderCustomLabel } from '#components/reports/graphs/renderCustomLabel';

import type { ReportDataset } from './formulaPreview';
import { formulaShares } from './formulaShares';
import { formatValue } from './formulaUnits';
import type { FormulaChartEntrance } from './useFormulaChartEntrance';

export type ShareType = 'pie' | 'donut' | 'treemap';

export function FormulaShareGraph({
  compact,
  unit,
  entrance,
  dataset,
  parents,
  type,
  number,
}: {
  dataset: ReportDataset;
  parents: Map<string, { id: string; name: string }>;
  type: ShareType;
  compact: boolean;
  unit?: string;
  entrance: FormulaChartEntrance;
  number: Intl.NumberFormat;
}) {
  const shares = formulaShares(dataset.rows, parents);
  if (shares === 'error') {
    return (
      <p>
        <Trans>
          Resolve formula errors before comparing shares. Missing results would
          change the total.
        </Trans>
      </p>
    );
  }
  if (shares === 'negative') {
    return (
      <p>
        <Trans>
          Shares cannot include negative values. Use bars for signed amounts or
          calculate positive spending totals.
        </Trans>
      </p>
    );
  }
  if (shares === 'empty') {
    return (
      <p>
        <Trans>
          No positive values in this range. Check the dates and filters.
        </Trans>
      </p>
    );
  }
  const { items, total } = shares;
  const colors = getColorScale('qualitative');
  const percent = new Intl.NumberFormat(number.resolvedOptions().locale, {
    style: 'percent',
    maximumFractionDigits: 2,
  });
  function detail(value: number) {
    return (
      formatValue(number, value, unit) +
      ' (' +
      percent.format(value / total) +
      ')'
    );
  }
  const slices = items.map(({ name, parent, value, groupIndex }, i) => ({
    name: parent ? parent.name + ' → ' + name : name,
    category: name,
    percentage: percent.format(value / total),
    parentName: parent?.name,
    value,
    fill: colors[(type === 'treemap' ? groupIndex : i) % colors.length],
  }));
  const positions = shareLabelPositions(slices, total);
  const groups = new Map<string, { name: string; children: typeof slices }>();
  const tree: Array<
    (typeof slices)[number] | { name: string; children: typeof slices }
  > = [];
  items.forEach(({ parent }, i) => {
    if (!parent) {
      tree.push(slices[i]);
      return;
    }
    let group = groups.get(parent.id);
    if (!group) {
      group = { name: parent.name, children: [] };
      groups.set(parent.id, group);
      tree.push(group);
    }
    group.children.push(slices[i]);
  });
  const tooltip = (
    <Tooltip
      isAnimationActive={false}
      contentStyle={{
        background: theme.menuBackground,
        color: theme.menuItemText,
        borderColor: theme.tableBorder,
      }}
      itemStyle={{ color: theme.menuItemText }}
      formatter={(value, name) => [detail(Number(value)), name]}
    />
  );
  return (
    <div
      style={{
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        flex: compact ? 1 : undefined,
      }}
    >
      {!compact && (
        <div>
          <Trans>
            Use shares for totals that add up, such as spending by category. Use
            bars for averages or rates.
          </Trans>
        </div>
      )}
      <div
        ref={entrance.observe}
        style={{
          height: compact ? undefined : 260,
          flex: compact ? 1 : undefined,
          minHeight: 170,
        }}
      >
        {entrance.ready && (
          <ResponsiveContainer width="100%" height="100%">
            {type === 'treemap' ? (
              <Treemap
                data={tree}
                dataKey="value"
                nodeGap={3}
                nodeInset={2}
                content={tile}
                {...entrance.animation}
                isUpdateAnimationActive={false}
              >
                {tooltip}
              </Treemap>
            ) : (
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={type === 'donut' ? '40%' : 0}
                  outerRadius="78%"
                  stroke={theme.tableBackground}
                  labelLine={false}
                  label={(props: PieLabelRenderProps) => {
                    const index = props.index;
                    const position = positions.get(index);
                    const slice = slices[index];
                    if (!position || !slice) return null;
                    const { cx, cy, outerRadius } = props;
                    const { side, x, y, offset } = position;
                    const radius = props.innerRadius
                      ? (props.innerRadius + outerRadius) / 2
                      : outerRadius * 0.7;
                    const fraction = slice.value / total;
                    const elbow = cx + side * (outerRadius + 14);
                    const length = Math.floor((cx - outerRadius - 24) / 7);
                    const title = slice.category;
                    const label =
                      title.length > length
                        ? title.slice(0, length - 1) + '…'
                        : title;
                    return (
                      <g pointerEvents="none">
                        {renderCustomLabel(
                          cx + x * radius,
                          cy + y * radius,
                          'middle',
                          Math.round(fraction * 100) + '%',
                          11,
                          fraction,
                          0.05,
                          theme.reportsInnerLabel,
                        )}
                        {length >= 4 && (
                          <>
                            <path
                              d={`M${cx + x * outerRadius},${cy + y * outerRadius} L${elbow},${cy + offset} h${side * 5}`}
                              fill="none"
                              stroke={theme.pageTextLight}
                            />
                            <text
                              x={elbow + side * 9}
                              y={cy + offset}
                              textAnchor={side === 1 ? 'start' : 'end'}
                              dominantBaseline="middle"
                              fill={theme.pageText}
                              fontSize={12}
                            >
                              {label}
                            </text>
                          </>
                        )}
                      </g>
                    );
                  }}
                  {...entrance.animation}
                />
                {tooltip}
              </PieChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
      <div style={{ maxHeight: 105, overflowY: 'auto' }}>
        {slices.map(({ name, value, fill }, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              gap: 6,
              alignItems: 'center',
              paddingBlock: 3,
            }}
          >
            <span
              style={{ background: fill, width: 10, height: 10, flexShrink: 0 }}
            />
            {name}
            <FinancialText style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>
              {detail(value)}
            </FinancialText>
          </div>
        ))}
      </div>
    </div>
  );
}

function tile({
  x,
  y,
  width,
  height,
  name,
  children,
  fill,
  category,
  parentName,
  percentage,
}: TreemapNode) {
  if (children?.length || typeof fill !== 'string') return <g />;
  const label = typeof category === 'string' ? category : name;
  const showShare =
    typeof percentage === 'string' &&
    width > percentage.length * 7 + 10 &&
    height > 42;
  const parent =
    typeof parentName === 'string' &&
    width > parentName.length * 7 + 10 &&
    height > (showShare ? 60 : 42)
      ? parentName
      : undefined;
  const lines = [parent, label, showShare ? percentage : undefined].filter(
    line => line !== undefined,
  );
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={fill} />
      {width > label.length * 7 + 10 && height > 24 && (
        <text
          x={x + width / 2}
          y={y + height / 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={theme.reportsInnerLabel}
        >
          {lines.map((line, i) => (
            <tspan
              key={i}
              x={x + width / 2}
              dy={i === 0 ? -(lines.length - 1) * 9 : 18}
              fontSize={line === label ? 13 : 11}
            >
              {line}
            </tspan>
          ))}
        </text>
      )}
    </g>
  );
}

// Match the pie's default start angle and direction. Keep the largest slices
// when a side runs out of space, preserving their vertical order.
function shareLabelPositions(slices: { value: number }[], total: number) {
  let sum = 0;
  const points = slices.map(({ value }, index) => {
    const angle = 2 * Math.PI * ((sum + value / 2) / total);
    sum += value;
    return { index, x: Math.cos(angle), y: -Math.sin(angle) };
  });
  const positions = new Map<
    number,
    { side: number; x: number; y: number; offset: number }
  >();
  for (const side of [-1, 1]) {
    const column = points
      .filter(point => Math.sign(point.x) === side)
      .slice(0, 13)
      .sort((a, b) => a.y - b.y);
    let previous = -132;
    column.forEach(({ index, x, y }, i) => {
      const bottom = 114 - (column.length - 1 - i) * 18;
      const offset = Math.min(bottom, Math.max(previous + 18, y * 108));
      positions.set(index, { side, x, y, offset });
      previous = offset;
    });
  }
  return positions;
}
