import { Trans, useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import { MAX_SAFE_NUMBER } from '@actual-app/core/shared/util';
import type {
  FxChanges,
  FxImpactMonth,
  FxImpactResult,
} from '@actual-app/core/types/models';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Container } from '#components/reports/Container';
import { getCustomTick } from '#components/reports/getCustomTick';
import { CurrencyFormatProvider } from '#hooks/currencyFormatContext';
import { useFormat } from '#hooks/useFormat';
import { useLocale } from '#hooks/useLocale';
import { usePrivacyMode } from '#hooks/usePrivacyMode';

import { FxAmount } from './FxImpactTable';

/** A selected-total field summed over the range: null if any month is unknown or the sum is out of range. */
export function sumFxRange(
  months: FxImpactMonth[],
  field: keyof FxChanges,
): number | null {
  let sum = 0n;
  for (const month of months) {
    const value = month.total[field];
    if (value === null) return null;
    sum += BigInt(value);
  }
  const bound = BigInt(MAX_SAFE_NUMBER);
  return sum > bound || sum < -bound ? null : Number(sum);
}

export function FxImpactSummary({
  result,
  compact = false,
}: {
  result: FxImpactResult;
  compact?: boolean;
}) {
  return (
    <CurrencyFormatProvider
      currencyCode={result.budgetCurrency}
      precision={result.basePrecision}
    >
      <MonthlyFxImpact months={result.months} compact={compact} />
    </CurrencyFormatProvider>
  );
}

function MonthlyFxImpact({
  months,
  compact,
}: {
  months: FxImpactMonth[];
  compact: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const format = useFormat();
  const privacyMode = usePrivacyMode();

  if (months.length === 0) {
    return (
      <p style={{ margin: 0, color: theme.pageTextSubdued }}>
        <Trans>No monthly FX data for this period.</Trans>
      </p>
    );
  }

  const chartLabel = t('Monthly FX impact');
  const data = months.map(({ month, total }) => ({
    month,
    realized: total.realized,
    unrealized: total.unrealized,
  }));
  const figures = [
    {
      field: 'realized',
      label: t('Realized'),
      color: theme.chartQual1,
      value: sumFxRange(months, 'realized'),
    },
    {
      field: 'unrealized',
      label: t('Unrealized change'),
      color: theme.chartQual5,
      value: sumFxRange(months, 'unrealized'),
    },
  ];
  const hasValues = data.some(
    month => month.realized !== null || month.unrealized !== null,
  );
  const isIncomplete =
    figures.some(figure => figure.value === null) ||
    months.some(month => month.total.incompleteAccountIds.length > 0);

  return (
    <View
      role={compact ? undefined : 'region'}
      aria-label={compact ? undefined : chartLabel}
      style={compact ? { flex: 1, gap: 6 } : { gap: 12 }}
    >
      <dl
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: compact ? '4px 16px' : 16,
          margin: 0,
        }}
      >
        {figures.map(({ field, label, value, color }) => (
          <div
            key={field}
            style={
              compact
                ? { flex: '1 0 auto' }
                : {
                    minWidth: 144,
                    padding: '8px 12px',
                    border: `1px solid ${theme.tableBorder}`,
                    borderRadius: 6,
                  }
            }
          >
            <dt
              style={{
                display: 'flex',
                gap: 6,
                alignItems: 'center',
                color: theme.pageTextSubdued,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  background: color,
                }}
              />
              {label}
            </dt>
            <dd
              style={{
                margin: 0,
                ...styles.mediumText,
                fontSize: compact ? 14 : 20,
              }}
            >
              <FxAmount value={value} />
            </dd>
          </div>
        ))}
      </dl>
      {hasValues ? (
        <View
          role={compact ? 'img' : undefined}
          aria-label={compact ? chartLabel : undefined}
          style={compact ? { flex: '1 1 0', minHeight: 52 } : undefined}
        >
          <Container
            style={compact ? { flex: 1, height: 'auto' } : { height: 240 }}
          >
            {(width, height) => (
              <BarChart
                width={width}
                height={height}
                data={data}
                accessibilityLayer={!compact}
                margin={{ top: 5, right: compact ? 0 : 12, bottom: 0, left: 0 }}
              >
                {!compact && (
                  <CartesianGrid vertical={false} stroke={theme.tableBorder} />
                )}
                <XAxis
                  dataKey="month"
                  tickFormatter={month =>
                    monthUtils.format(month, compact ? 'MMM' : 'MMM yy', locale)
                  }
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: theme.pageTextSubdued, fontSize: 11 }}
                  height={20}
                  minTickGap={compact ? 8 : 20}
                />
                <YAxis
                  hide={compact}
                  width="auto"
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: theme.pageTextSubdued, fontSize: 11 }}
                  domain={[
                    (min: number) => Math.min(0, min),
                    (max: number) => Math.max(1, max),
                  ]}
                  tickFormatter={value =>
                    getCustomTick(format(value, 'financial'), privacyMode)
                  }
                />
                <ReferenceLine y={0} stroke={theme.pageTextLight} />
                {!compact && (
                  <Tooltip
                    filterNull={false}
                    isAnimationActive={false}
                    cursor={false}
                    labelFormatter={month =>
                      typeof month === 'string'
                        ? monthUtils.format(month, 'MMMM yyyy', locale)
                        : month
                    }
                    formatter={value => (
                      <FxAmount
                        value={typeof value === 'number' ? value : null}
                      />
                    )}
                    contentStyle={{
                      background: theme.menuBackground,
                      color: theme.menuItemText,
                      border: `1px solid ${theme.tableBorder}`,
                      borderRadius: 4,
                    }}
                    itemStyle={{ color: theme.menuItemText }}
                  />
                )}
                {figures.map(({ field, label, color }) => (
                  <Bar
                    key={field}
                    dataKey={field}
                    name={label}
                    fill={color}
                    maxBarSize={compact ? 12 : 28}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            )}
          </Container>
        </View>
      ) : (
        <p style={{ margin: 0, color: theme.pageTextSubdued }}>
          <Trans>Monthly FX figures are unavailable.</Trans>
        </p>
      )}
      {isIncomplete && (
        <p style={{ margin: 0, color: theme.warningText }}>
          <Trans>Incomplete</Trans>
        </p>
      )}
    </View>
  );
}
