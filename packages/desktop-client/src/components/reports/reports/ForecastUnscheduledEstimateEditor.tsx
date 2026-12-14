import { Trans, useTranslation } from 'react-i18next';

import { Input } from '@actual-app/components/input';
import { Select } from '@actual-app/components/select';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import {
  DEFAULT_LOOKBACK_MONTHS,
  MAX_LOOKBACK_MONTHS,
  normalizeUnscheduledEstimate,
} from '@actual-app/core/shared/forecast-unscheduled';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  ForecastUnscheduledEstimate,
  ResolvedForecastUnscheduledEstimate,
} from '@actual-app/core/types/models/forecast';

import { AmountInput } from '#components/util/AmountInput';
import { useLocale } from '#hooks/useLocale';

import { ForecastAmount } from './ForecastAmount';

type EstimateMode = 'none' | ForecastUnscheduledEstimate['mode'];

export function ForecastUnscheduledEstimateEditor({
  lineId,
  estimate,
  resolved,
  onChange,
}: {
  lineId: string;
  estimate: ForecastUnscheduledEstimate | undefined;
  resolved: ResolvedForecastUnscheduledEstimate | undefined;
  onChange: (estimate: ForecastUnscheduledEstimate | undefined) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const mode: EstimateMode = estimate?.mode ?? 'none';
  const modeId = `forecast-estimate-mode-${lineId}`;
  const valueId = `forecast-estimate-value-${lineId}`;
  const formatMonth = (month: string) =>
    monthUtils.format(month, 'MMM yyyy', locale);

  function onModeChange(newMode: EstimateMode) {
    if (newMode === mode) {
      return;
    }
    if (newMode === 'manual') {
      onChange({
        mode: 'manual',
        // Start from the look-back result so switching keeps the projection.
        monthlyAmount: resolved?.monthlyAmount ?? 0,
      });
    } else if (newMode === 'lookback') {
      onChange({ mode: 'lookback', months: DEFAULT_LOOKBACK_MONTHS });
    } else {
      onChange(undefined);
    }
  }

  function onMonthsChange(value: string) {
    const next =
      value.trim() === ''
        ? undefined
        : normalizeUnscheduledEstimate({
            mode: 'lookback',
            months: Number(value),
          });
    // Keep the saved value when the field is cleared or invalid.
    onChange(next ?? estimate);
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
      }}
    >
      <label htmlFor={modeId}>
        <Trans>Unscheduled spending</Trans>:
      </label>
      <Select
        id={modeId}
        value={mode}
        onChange={onModeChange}
        options={[
          ['none', t('Not estimated')],
          ['manual', t('Fixed monthly amount')],
          ['lookback', t('Average of past months')],
        ]}
      />
      {estimate?.mode === 'manual' && (
        <>
          <label htmlFor={valueId}>
            <Trans>Per month</Trans>
          </label>
          <AmountInput
            id={valueId}
            value={estimate.monthlyAmount}
            zeroSign="-"
            onUpdate={monthlyAmount =>
              onChange({ mode: 'manual', monthlyAmount })
            }
            style={{ width: 140 }}
          />
        </>
      )}
      {estimate?.mode === 'lookback' && (
        <>
          <label htmlFor={valueId}>
            <Trans>Months</Trans>
          </label>
          <Input
            // Remount when the saved value changes so the field shows it.
            key={estimate.months}
            id={valueId}
            type="number"
            min={1}
            max={MAX_LOOKBACK_MONTHS}
            step={1}
            defaultValue={String(estimate.months)}
            onUpdate={onMonthsChange}
            onEnter={onMonthsChange}
            style={{ width: 70 }}
          />
          {resolved?.lookback && (
            <span style={{ color: theme.pageTextLight }}>
              {resolved.lookback.months === 0 ? (
                <Trans>No complete month of history yet</Trans>
              ) : (
                <Trans count={resolved.lookback.months}>
                  <ForecastAmount amount={resolved.monthlyAmount} /> per month,
                  averaged over {{ count: resolved.lookback.months }} complete
                  months (
                  {{ fromMonth: formatMonth(resolved.lookback.fromMonth) }} to{' '}
                  {{ toMonth: formatMonth(resolved.lookback.toMonth) }})
                </Trans>
              )}
            </span>
          )}
        </>
      )}
    </View>
  );
}
