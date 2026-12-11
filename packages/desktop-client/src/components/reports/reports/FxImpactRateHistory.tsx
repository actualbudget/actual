import { useId, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Select } from '@actual-app/components/select';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import type { FxImpactResult } from '@actual-app/core/types/models';
import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { Container } from '#components/reports/Container';
import { getCustomTick } from '#components/reports/getCustomTick';
import { useLanguage, useLocale } from '#hooks/useLocale';
import { usePrivacyMode } from '#hooks/usePrivacyMode';

export function FxImpactRateHistory({ result }: { result: FxImpactResult }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const language = useLanguage();
  const privacyMode = usePrivacyMode();
  const titleId = useId();
  const [currency, setCurrency] = useState('');
  const { rateHistory, budgetCurrency } = result;
  const selected =
    rateHistory.find(series => series.currency === currency) ??
    rateHistory.find(series =>
      series.points.some(point => point.rate !== null),
    ) ??
    rateHistory[0];
  if (!selected) return null;

  const data = selected.points.map(({ date, rate }) => ({
    time: Date.parse(date),
    value: rate ? 1 / Number(rate.rate) : null,
    fallbackDate: rate?.fallback ? rate.timestamp?.slice(0, 10) : undefined,
  }));
  const pairLabel = (code: string) =>
    t('1 {{currency}} in {{base}}', {
      base: budgetCurrency,
      currency: code,
    });
  const rateFormatter = new Intl.NumberFormat(language, {
    maximumSignificantDigits: 6,
  });
  const formatDay = (time: number, pattern: string) =>
    monthUtils.format(
      new Date(time).toISOString().slice(0, 10),
      pattern,
      locale,
    );

  return (
    <section aria-labelledby={titleId} style={{ display: 'grid', gap: 8 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <h2 id={titleId} style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>
          <Trans>Reference rates on transaction dates</Trans>
        </h2>
        {rateHistory.length > 1 ? (
          <Select
            options={rateHistory.map(series => [
              series.currency,
              pairLabel(series.currency),
            ])}
            value={selected.currency}
            onChange={setCurrency}
          />
        ) : (
          <span style={{ color: theme.pageTextSubdued }}>
            {pairLabel(selected.currency)}
          </span>
        )}
      </View>
      {data.some(point => point.value !== null) ? (
        <>
          <Container style={{ height: 180 }}>
            {(width, height) => (
              <LineChart
                width={width}
                height={height}
                data={data}
                margin={{ top: 8, right: 18, bottom: 0, left: 0 }}
              >
                <CartesianGrid vertical={false} stroke={theme.tableBorder} />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  ticks={
                    data.length <= 6 ? data.map(point => point.time) : undefined
                  }
                  tickFormatter={time => formatDay(time, 'MMM d')}
                  tick={{ fill: theme.pageText, fontSize: 11 }}
                  tickLine={false}
                  height={22}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  width="auto"
                  tickFormatter={rate =>
                    getCustomTick(rateFormatter.format(rate), privacyMode)
                  }
                  tick={{ fill: theme.pageText, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  filterNull={false}
                  isAnimationActive={false}
                  labelFormatter={time => {
                    if (typeof time !== 'number') return time;
                    const day = formatDay(time, 'MMM d, yyyy');
                    const effective = data.find(
                      point => point.time === time,
                    )?.fallbackDate;
                    return effective ? (
                      <Trans>
                        {{ day }} (rate from{' '}
                        {{
                          date: monthUtils.format(
                            effective,
                            'MMM d, yyyy',
                            locale,
                          ),
                        }}
                        )
                      </Trans>
                    ) : (
                      day
                    );
                  }}
                  formatter={value =>
                    typeof value === 'number' ? (
                      <PrivacyFilter>
                        <FinancialText>
                          <Trans>
                            1 {{ currency: selected.currency }} ={' '}
                            {{ rate: rateFormatter.format(value) }}{' '}
                            {{ base: budgetCurrency }}
                          </Trans>
                        </FinancialText>
                      </PrivacyFilter>
                    ) : (
                      <Trans>No rate</Trans>
                    )
                  }
                  contentStyle={{
                    background: theme.menuBackground,
                    color: theme.menuItemText,
                    border: `1px solid ${theme.tableBorder}`,
                  }}
                  itemStyle={{ color: theme.menuItemText }}
                />
                <Line
                  dataKey="value"
                  name={t('Rate')}
                  stroke={theme.chartQual1}
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            )}
          </Container>
          {data.some(point => point.value === null) && (
            <p style={{ margin: 0, color: theme.pageTextSubdued }}>
              <Trans>Gaps indicate dates with no applicable rate.</Trans>
            </p>
          )}
        </>
      ) : (
        <p style={{ margin: 0, color: theme.pageTextSubdued }}>
          <Trans>No saved rates apply to these transaction dates.</Trans>
        </p>
      )}
    </section>
  );
}
