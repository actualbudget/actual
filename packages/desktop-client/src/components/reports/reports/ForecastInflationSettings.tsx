import { useState } from 'react';
import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Input } from '@actual-app/components/input';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { currentDay } from '@actual-app/core/shared/months';
import type { ForecastInflation } from '@actual-app/core/types/models/forecast';

import { readForecastInflation } from './forecastPurchasingPower';

function inflationPercent(inflationRate: number) {
  return Number((inflationRate * 100).toPrecision(15));
}

export function ForecastInflationSettings({
  inflation,
  onApply,
}: {
  inflation?: ForecastInflation;
  onApply: (inflation: ForecastInflation | undefined) => void;
}) {
  const [anchorDate, setAnchorDate] = useState(
    inflation?.anchorDate ?? currentDay,
  );
  const [rate, setRate] = useState(
    inflation ? String(inflationPercent(inflation.inflationRate)) : '',
  );
  const [isInvalid, setIsInvalid] = useState(false);

  return (
    <form
      id="forecast-inflation-settings"
      noValidate
      onSubmit={event => {
        event.preventDefault();
        const next = readForecastInflation({
          anchorDate,
          inflationRate: rate.trim() ? Number(rate) / 100 : NaN,
        });
        if (!next) {
          setIsInvalid(true);
          return;
        }
        onApply(next);
      }}
      style={{
        borderBottom: `1px solid ${theme.tableBorder}`,
        marginBottom: 12,
        padding: '12px 0',
      }}
    >
      <Text style={{ color: theme.pageTextLight, fontSize: 13 }}>
        <Trans>
          Show what forecast balances would buy at the prices on the selected
          date. This leaves transactions, schedules, and budgeted amounts
          unchanged.
        </Trans>
      </Text>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          gap: 12,
          marginTop: 8,
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Trans>Annual inflation (%)</Trans>
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="any"
            required
            value={rate}
            onChange={event => {
              setRate(event.target.value);
              setIsInvalid(false);
            }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Trans>Anchor date</Trans>
          <Input
            type="date"
            required
            value={anchorDate}
            onChange={event => {
              setAnchorDate(event.target.value);
              setIsInvalid(false);
            }}
          />
        </label>
        <Button type="submit" variant="primary">
          <Trans>Show purchasing power</Trans>
        </Button>
        {inflation && (
          <Button onPress={() => onApply(undefined)}>
            <Trans>Show nominal balances</Trans>
          </Button>
        )}
      </View>
      {isInvalid && (
        <Text role="alert" style={{ color: theme.errorText, marginTop: 8 }}>
          <Trans>
            Enter a date and an annual inflation rate from 0% to 100%.
          </Trans>
        </Text>
      )}
    </form>
  );
}

export function ForecastInflationCaption({
  inflation,
}: {
  inflation: ForecastInflation;
}) {
  const { anchorDate } = inflation;
  const rate = inflationPercent(inflation.inflationRate);
  return (
    <Text style={{ color: theme.pageTextLight, fontSize: 12 }}>
      <Trans>
        Purchasing power in {{ anchorDate }} money at {{ rate }}% annual
        inflation
      </Trans>
    </Text>
  );
}
