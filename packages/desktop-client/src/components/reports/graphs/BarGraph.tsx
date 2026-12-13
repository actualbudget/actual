// @ts-strict-ignore
import React, { useState } from 'react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { AlignedText } from '@actual-app/components/aligned-text';
import { theme } from '@actual-app/components/theme';
import type {
  balanceTypeOpType,
  DataEntity,
  GroupedEntity,
  IntervalEntity,
  RuleConditionEntity,
} from '@actual-app/core/types/models';
import { css } from '@emotion/css';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Rectangle,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BarShapeProps } from 'recharts';

import { FinancialText } from '#components/FinancialText';
import { useRechartsAnimation } from '#components/reports/chart-theme';
import {
  canFitCompactCategoryLabels,
  COMPACT_X_AXIS_FONT_SIZE,
  COMPACT_X_AXIS_HEIGHT,
  COMPACT_X_AXIS_TICK_SIZE,
  countGraphemes,
  getCompactLabelCapacity,
  hasRoomForCompactXAxis,
  truncateToCapacity,
} from '#components/reports/compactXAxis';
import { Container } from '#components/reports/Container';
import { getCustomTick } from '#components/reports/getCustomTick';
import { numberFormatterTooltip } from '#components/reports/numberFormatter';
import { useAccounts } from '#hooks/useAccounts';
import { useCategories } from '#hooks/useCategories';
import { useFormat } from '#hooks/useFormat';
import type { FormatType } from '#hooks/useFormat';
import { useNavigate } from '#hooks/useNavigate';
import { usePrivacyMode } from '#hooks/usePrivacyMode';

import { adjustTextSize } from './adjustTextSize';
import { renderCustomLabel } from './renderCustomLabel';
import { showActivity } from './showActivity';

type PayloadChild = {
  props: {
    name: string;
    fill: string;
  };
};

type PayloadItem = {
  payload: {
    name: string;
    totalAssets: number;
    totalDebts: number;
    netAssets: number;
    netDebts: number;
    totalTotals: number;
    totalBudgeted: number;
    networth: number;
    totalChange: number;
    children: [PayloadChild];
  };
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: PayloadItem[];
  balanceTypeOp?: balanceTypeOpType;
  yAxis?: string;
  format: (value: unknown, type: FormatType) => string;
};

const CustomTooltip = ({
  active,
  payload,
  balanceTypeOp,
  yAxis,
  format,
}: CustomTooltipProps) => {
  const { t } = useTranslation();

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
            <strong>{payload[0].payload[yAxis]}</strong>
          </div>
          <div style={{ lineHeight: 1.5 }}>
            {['totalAssets', 'totalTotals', 'totalBudgeted'].includes(
              balanceTypeOp,
            ) && (
              <AlignedText
                left={t('Assets:')}
                right={
                  <FinancialText>
                    {format(payload[0].payload.totalAssets, 'financial')}
                  </FinancialText>
                }
              />
            )}
            {['totalDebts', 'totalTotals', 'totalBudgeted'].includes(
              balanceTypeOp,
            ) && (
              <AlignedText
                left={t('Debts:')}
                right={
                  <FinancialText>
                    {format(payload[0].payload.totalDebts, 'financial')}
                  </FinancialText>
                }
              />
            )}
            {['netAssets'].includes(balanceTypeOp) && (
              <AlignedText
                left={t('Net Assets:')}
                right={
                  <FinancialText>
                    {format(payload[0].payload.netAssets, 'financial')}
                  </FinancialText>
                }
              />
            )}
            {['netDebts'].includes(balanceTypeOp) && (
              <AlignedText
                left={t('Net Debts:')}
                right={
                  <FinancialText>
                    {format(payload[0].payload.netDebts, 'financial')}
                  </FinancialText>
                }
              />
            )}
            {['totalTotals', 'totalBudgeted'].includes(balanceTypeOp) && (
              <AlignedText
                left={
                  balanceTypeOp === 'totalBudgeted' ? t('Budgeted:') : t('Net:')
                }
                right={
                  <FinancialText as="strong">
                    {format(
                      balanceTypeOp === 'totalBudgeted'
                        ? payload[0].payload.totalBudgeted
                        : payload[0].payload.totalTotals,
                      'financial',
                    )}
                  </FinancialText>
                }
              />
            )}
          </div>
        </div>
      </div>
    );
  }
};

const customLabel = (props, typeOp, format) => {
  const calcX = props.x + props.width / 2;
  const calcY = props.y - (props.value > 0 ? 15 : -15);
  const textAnchor = 'middle';
  const display =
    props.value !== 0 && `${format(props.value, 'financial-no-decimals')}`;
  const textSize = adjustTextSize({
    sized: props.width,
    type:
      typeOp === 'totalTotals' || typeOp === 'totalBudgeted'
        ? 'default'
        : 'variable',
    values: props.value,
  });

  return renderCustomLabel(calcX, calcY, textAnchor, display, textSize);
};

type ReportDrilldownPayload = Pick<GroupedEntity, 'uncategorizedId'>;

function hasUncategorizedId(value: unknown): value is ReportDrilldownPayload {
  return (
    value !== null && typeof value === 'object' && 'uncategorizedId' in value
  );
}

// Recharts types the bar's payload as `any`, so check it holds interval dates
type IntervalDrilldownPayload = Pick<
  IntervalEntity,
  'intervalStartDate' | 'intervalEndDate'
>;

function hasIntervalDates(value: unknown): value is IntervalDrilldownPayload {
  return (
    value !== null && typeof value === 'object' && 'intervalStartDate' in value
  );
}

type BarGraphProps = {
  style?: CSSProperties;
  data: DataEntity;
  filters: RuleConditionEntity[];
  groupBy: string;
  balanceTypeOp: balanceTypeOpType;
  compact?: boolean;
  viewLabels: boolean;
  showHiddenCategories?: boolean;
  showOffBudget?: boolean;
  showTooltip?: boolean;
};

export function BarGraph({
  style,
  data,
  filters,
  groupBy,
  balanceTypeOp,
  compact,
  viewLabels,
  showHiddenCategories,
  showOffBudget,
  showTooltip = true,
}: BarGraphProps) {
  const animationProps = useRechartsAnimation();
  const navigate = useNavigate();
  const { data: categories = { grouped: [], list: [] } } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const privacyMode = usePrivacyMode();
  const format = useFormat();

  const [pointer, setPointer] = useState('');

  const isIntervalGroup = groupBy === 'Interval';
  const yAxis = isIntervalGroup ? 'date' : 'name';
  const splitData = groupBy === 'Interval' ? 'intervalData' : 'data';
  const labelsMargin = viewLabels ? 30 : 0;

  const getVal = obj => {
    if (['totalDebts', 'netDebts'].includes(balanceTypeOp)) {
      return -1 * obj[balanceTypeOp];
    }

    return obj[balanceTypeOp];
  };

  const longestLabelLength = data[splitData]
    .map(c => countGraphemes(c[yAxis]))
    .reduce((acc, cur) => (cur > acc ? cur : acc), 0);

  const largestValue = data[splitData]
    .map(c => c[balanceTypeOp])
    .reduce((acc, cur) => (Math.abs(cur) > Math.abs(acc) ? cur : acc), 0);

  // The wide margin only makes room for the Y axis labels, which are not
  // drawn in compact (dashboard) mode, so skip it there.
  const leftMargin = !compact && Math.abs(largestValue) > 1000000 ? 20 : 0;

  return (
    <Container
      style={{
        ...style,
        ...(compact && { height: 'auto' }),
      }}
    >
      {(width, height) => {
        // Every bar gets a label, so each one has to fit under its own bar
        const labelCapacity = getCompactLabelCapacity(
          width,
          data[splitData]?.length ?? 0,
        );
        const showCompactXAxis =
          hasRoomForCompactXAxis(height) &&
          (isIntervalGroup || canFitCompactCategoryLabels(labelCapacity));

        return (
          data[splitData] && (
            <div>
              {!compact && <div style={{ marginTop: '15px' }} />}
              <BarChart<GroupedEntity | IntervalEntity>
                responsive
                width={width}
                height={height}
                stackOffset="sign"
                data={data[splitData]}
                style={{ cursor: pointer }}
                margin={{
                  top: labelsMargin,
                  right: 0,
                  left: leftMargin,
                  bottom: 0,
                }}
              >
                {showTooltip && (
                  <Tooltip
                    cursor={{ fill: 'transparent' }}
                    content={
                      <CustomTooltip
                        balanceTypeOp={balanceTypeOp}
                        yAxis={yAxis}
                        format={format}
                      />
                    }
                    formatter={numberFormatterTooltip}
                    isAnimationActive={false}
                  />
                )}
                {!compact && <CartesianGrid strokeDasharray="3 3" />}
                {compact ? (
                  <XAxis
                    dataKey={yAxis}
                    hide={!showCompactXAxis}
                    height={COMPACT_X_AXIS_HEIGHT}
                    tickSize={COMPACT_X_AXIS_TICK_SIZE}
                    tickMargin={1}
                    // Dates can skip a few ticks; categories each need their own
                    interval={isIntervalGroup ? 'preserveStartEnd' : 0}
                    minTickGap={isIntervalGroup ? 10 : 0}
                    tickFormatter={value =>
                      isIntervalGroup
                        ? value
                        : truncateToCapacity(value, labelCapacity)
                    }
                    tick={{
                      fill: theme.pageText,
                      fontSize: COMPACT_X_AXIS_FONT_SIZE,
                    }}
                    tickLine={{ stroke: theme.pageText }}
                  />
                ) : (
                  <XAxis
                    dataKey={yAxis}
                    angle={-35}
                    height={Math.sqrt(longestLabelLength) * 25}
                    tick={{ fill: theme.pageText, textAnchor: 'end' }}
                    tickLine={{ stroke: theme.pageText }}
                  />
                )}
                {!compact && (
                  <YAxis
                    tickFormatter={value =>
                      getCustomTick(
                        format(value, 'financial-no-decimals'),
                        privacyMode,
                      )
                    }
                    tick={{ fill: theme.pageText }}
                    tickLine={{ stroke: theme.pageText }}
                    tickSize={0}
                  />
                )}
                {!compact && (
                  <ReferenceLine y={0} stroke={theme.pageTextLight} />
                )}
                <Bar
                  dataKey={val => getVal(val)}
                  stackId="a"
                  {...animationProps}
                  onMouseLeave={() => setPointer('')}
                  onMouseEnter={() => setPointer('pointer')}
                  onClick={item => {
                    if (compact && !showTooltip) {
                      return;
                    }

                    const intervalPayload = hasIntervalDates(item.payload)
                      ? item.payload
                      : undefined;
                    const itemPayload = hasUncategorizedId(item.payload)
                      ? item.payload
                      : undefined;

                    // Interval bars drill down by their own date range instead of a field
                    const drilldown =
                      groupBy === 'Interval'
                        ? {
                            startDate:
                              intervalPayload?.intervalStartDate ??
                              data.startDate,
                            endDate:
                              intervalPayload?.intervalEndDate ?? data.endDate,
                          }
                        : {
                            startDate: data.startDate,
                            endDate: data.endDate,
                            field: groupBy.toLowerCase(),
                            id: item.id,
                            uncategorizedId: itemPayload?.uncategorizedId,
                          };

                    showActivity({
                      navigate,
                      categories,
                      accounts,
                      balanceTypeOp,
                      filters,
                      showHiddenCategories,
                      showOffBudget,
                      type: 'totals',
                      ...drilldown,
                      bucketTagNames: item.payload.bucketTagNames,
                      scopeTagNames: data.scopeTagNames,
                    });
                  }}
                  shape={(props: BarShapeProps) => (
                    <Rectangle
                      {...props}
                      fill={
                        data.legend[props.index]?.color ??
                        props.fill ??
                        undefined
                      }
                    />
                  )}
                >
                  {viewLabels && !compact && (
                    <LabelList
                      dataKey={val => getVal(val)}
                      content={e => customLabel(e, balanceTypeOp, format)}
                    />
                  )}
                </Bar>
              </BarChart>
            </div>
          )
        );
      }}
    </Container>
  );
}
