import { Trans, useTranslation } from 'react-i18next';

import type { CSSProperties } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { css } from '@emotion/css';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { FinancialText } from '#components/FinancialText';
import { useRechartsAnimation } from '#components/reports/chart-theme';
import {
  COMPACT_X_AXIS_FONT_SIZE,
  COMPACT_X_AXIS_HEIGHT,
  COMPACT_X_AXIS_TICK_SIZE,
  hasRoomForCompactXAxis,
} from '#components/reports/compactXAxis';
import { Container } from '#components/reports/Container';
import { useFormat } from '#hooks/useFormat';
import { usePrivacyMode } from '#hooks/usePrivacyMode';

type PayloadItem = {
  payload: {
    x: string;
    investmentIncome: number | string;
    expenses: number | string;
    nestEgg: number | string;
    adjustedExpenses?: number | string;
    isProjection?: boolean;
  };
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: PayloadItem[];
};

function CustomTooltip({ active, payload }: CustomTooltipProps) {
  const { t } = useTranslation();
  const format = useFormat();

  if (active && payload && payload.length) {
    return (
      <div
        className={css({
          zIndex: 1000,
          pointerEvents: 'none',
          borderRadius: 2,
          // oxlint-disable-next-line actual/no-color-literals
          boxShadow: '0 1px 6px rgba(0, 0, 0, .20)',
          backgroundColor: theme.menuBackground,
          color: theme.menuItemText,
          padding: 10,
        })}
      >
        <div>
          <div style={{ marginBottom: 10 }}>
            <strong>{payload[0].payload.x}</strong>
            {payload[0].payload.isProjection ? (
              <span style={{ marginLeft: 8, opacity: 0.7 }}>
                {t('(projected)')}
              </span>
            ) : null}
          </div>
          <div style={{ lineHeight: 1.5 }}>
            <View
              className={css({
                display: 'flex',
                justifyContent: 'space-between',
              })}
            >
              <div>
                <Trans>Monthly investment income:</Trans>
              </div>
              <div>
                <FinancialText>
                  {format(payload[0].payload.investmentIncome, 'financial')}
                </FinancialText>
              </div>
            </View>
            <View
              className={css({
                display: 'flex',
                justifyContent: 'space-between',
              })}
            >
              <div>
                <Trans>Monthly expenses:</Trans>
              </div>
              <div>
                <FinancialText>
                  {format(payload[0].payload.expenses, 'financial')}
                </FinancialText>
              </div>
            </View>
            {payload[0].payload.adjustedExpenses != null && (
              <View
                className={css({
                  display: 'flex',
                  justifyContent: 'space-between',
                })}
              >
                <div>
                  <Trans>Target income:</Trans>
                </div>
                <div>
                  <FinancialText>
                    {format(payload[0].payload.adjustedExpenses, 'financial')}
                  </FinancialText>
                </div>
              </View>
            )}
            <View
              className={css({
                display: 'flex',
                justifyContent: 'space-between',
              })}
            >
              <div>
                <Trans>Life savings:</Trans>
              </div>
              <div>
                <FinancialText>
                  {format(payload[0].payload.nestEgg, 'financial')}
                </FinancialText>
              </div>
            </View>
          </div>
        </div>
      </div>
    );
  }
  return null;
}

type CrossoverGraphProps = {
  style?: CSSProperties;
  graphData: {
    data: Array<{
      x: string;
      investmentIncome: number;
      expenses: number;
      nestEgg: number;
      adjustedExpenses?: number;
      isProjection?: boolean;
    }>;
    start: string;
    end: string;
    crossoverXLabel?: string | null;
  };
  compact?: boolean;
  showTooltip?: boolean;
};

export function CrossoverGraph({
  style,
  graphData,
  compact = false,
  showTooltip = true,
}: CrossoverGraphProps) {
  const privacyMode = usePrivacyMode();
  const format = useFormat();
  const animationProps = useRechartsAnimation({ animationDuration: 1000 });

  const tickFormatter = (tick: number) => {
    if (privacyMode) {
      return '...';
    }
    return `${format(Math.round(tick), 'financial-no-decimals')}`;
  };

  return (
    <Container
      style={{
        ...style,
        ...(compact && { height: 'auto' }),
      }}
    >
      {(width, height) => (
        <LineChart
          width={width}
          height={height}
          data={graphData.data}
          margin={{
            top: compact ? 0 : 15,
            right: 0,
            left: compact ? 0 : 20,
            bottom: compact ? 0 : 10,
          }}
        >
          {!compact && <CartesianGrid strokeDasharray="3 3" />}
          <XAxis
            dataKey="x"
            hide={compact && !hasRoomForCompactXAxis(height)}
            {...(compact && {
              height: COMPACT_X_AXIS_HEIGHT,
              tickSize: COMPACT_X_AXIS_TICK_SIZE,
              tickMargin: 1,
              interval: 'preserveStartEnd',
              minTickGap: 10,
            })}
            tick={{
              fill: theme.pageText,
              ...(compact && { fontSize: COMPACT_X_AXIS_FONT_SIZE }),
            }}
            tickLine={{ stroke: theme.pageText }}
          />
          <YAxis
            hide={compact}
            tickFormatter={tickFormatter}
            tick={{ fill: theme.pageText }}
            tickLine={{ stroke: theme.pageText }}
          />
          {showTooltip && (
            <Tooltip content={<CustomTooltip />} isAnimationActive={false} />
          )}
          {graphData.crossoverXLabel && (
            <ReferenceLine
              x={graphData.crossoverXLabel}
              stroke={theme.noticeText}
              strokeDasharray="4 4"
            />
          )}
          <Line
            type="monotone"
            dataKey="investmentIncome"
            dot={false}
            stroke={theme.reportsNumberPositive}
            strokeWidth={2}
            {...animationProps}
          />
          <Line
            type="monotone"
            dataKey="expenses"
            dot={false}
            stroke={theme.reportsNumberNegative}
            strokeWidth={2}
            {...animationProps}
          />
          <Line
            type="monotone"
            dataKey="adjustedExpenses"
            dot={false}
            stroke={theme.reportsNumberNegative}
            strokeWidth={2}
            strokeDasharray="5 5"
            {...animationProps}
          />
        </LineChart>
      )}
    </Container>
  );
}
