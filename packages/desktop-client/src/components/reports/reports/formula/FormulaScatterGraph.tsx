import { Trans, useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { FinancialText } from '#components/FinancialText';

import { FormulaLegend } from './FormulaLegend';
import type { ReportDataset } from './formulaPreview';
import { scatterPoints } from './formulaScatter';
import { formatValue } from './formulaUnits';
import type { FormulaChartEntrance } from './useFormulaChartEntrance';

type Axis = {
  unit?: string;
  color: string;
  name: string;
  dataset?: ReportDataset;
};

export function FormulaScatterGraph({
  compact,
  entrance,
  x,
  y,
  guide,
  number,
}: {
  x?: Axis;
  y?: Axis;
  guide: boolean;
  compact: boolean;
  entrance: FormulaChartEntrance;
  number: Intl.NumberFormat;
}) {
  const { t } = useTranslation();
  if (!x || !y) {
    return (
      <p>
        <Trans>Choose a different formula for each axis.</Trans>
      </p>
    );
  }
  if (!x.dataset || !y.dataset) return null;
  const points = scatterPoints(x.dataset, y.dataset);
  if (!points.length) {
    return (
      <p>
        <Trans>No groups have numeric results on both axes.</Trans>
      </p>
    );
  }
  const min = points.reduce((low, p) => Math.min(low, p.x, p.y), 0);
  const max = points.reduce((high, p) => Math.max(high, p.x, p.y), 0);
  const upper = max === min ? 1 : max;
  const domain = guide ? [min, upper] : undefined;
  const excluded = x.dataset.rows.length - points.length;
  return (
    <>
      {excluded > 0 && (
        <div>
          <Trans count={excluded}>
            Groups without a numeric pair omitted: {{ count: excluded }}
          </Trans>
        </div>
      )}
      <FormulaLegend
        plots={[
          {
            key: 'pair',
            name: t('{{y}} vs {{x}}', { y: y.name, x: x.name }),
            color: y.color,
            chartType: 'points',
          },
        ]}
      />
      <div
        ref={entrance.observe}
        style={{
          height: compact ? undefined : 260,
          flex: compact ? 1 : undefined,
          minHeight: 170,
          margin: '12px 0',
        }}
      >
        {entrance.ready && (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ left: 24, top: 12, right: 30, bottom: 22 }}>
              <CartesianGrid vertical={false} stroke={theme.tableBorder} />
              <XAxis
                type="number"
                dataKey="x"
                name={x.name}
                domain={domain}
                stroke={theme.pageText}
                tickFormatter={value => formatValue(number, value, x.unit)}
                label={{
                  value: x.name,
                  position: 'bottom',
                  fill: theme.pageText,
                }}
              />
              <YAxis
                type="number"
                dataKey="y"
                name={y.name}
                domain={domain}
                stroke={theme.pageText}
                width="auto"
                tickFormatter={value => formatValue(number, value, y.unit)}
                label={{
                  value: y.name,
                  angle: -90,
                  position: 'left',
                  fill: theme.pageText,
                }}
              />
              {guide && (
                <ReferenceLine
                  segment={[
                    { x: min, y: min },
                    { x: upper, y: upper },
                  ]}
                  stroke={theme.pageTextLight}
                  strokeDasharray="5 4"
                />
              )}
              <Tooltip
                isAnimationActive={false}
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload;
                  if (!active || !point) return null;
                  const labels = points
                    .filter(item => item.x === point.x && item.y === point.y)
                    .map(item => item.label);
                  return (
                    <div
                      style={{
                        maxWidth: 260,
                        whiteSpace: 'normal',
                        padding: 10,
                        background: theme.menuBackground,
                        color: theme.menuItemText,
                        border: '1px solid ' + theme.tableBorder,
                      }}
                    >
                      <strong>{labels.join(', ')}</strong>
                      <div>
                        {x.name}{' '}
                        <FinancialText>
                          {formatValue(number, point.x, x.unit)}
                        </FinancialText>
                      </div>
                      <div>
                        {y.name}{' '}
                        <FinancialText>
                          {formatValue(number, point.y, y.unit)}
                        </FinancialText>
                      </div>
                    </div>
                  );
                }}
              />
              <Scatter data={points} fill={y.color} {...entrance.animation} />
            </ScatterChart>
          </ResponsiveContainer>
        )}
      </div>
    </>
  );
}
