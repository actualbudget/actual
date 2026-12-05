import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { listen, send } from '@actual-app/core/platform/client/connection';
import { DEFAULT_RATE_PROVIDER } from '@actual-app/core/shared/exchange-rate';
import * as monthUtils from '@actual-app/core/shared/months';
import type { MissingRatesProgress } from '@actual-app/core/types/models/exchange-rate-history';

import { useSyncedPref } from '#hooks/useSyncedPref';

type MissingQuote = { date: string; currency: string };

function buildRanges(quotes: readonly MissingQuote[], today: string) {
  const spans = new Map<string, { from: string; to: string }>();
  for (const { currency, date } of quotes) {
    if (date > today) continue;
    const existing = spans.get(currency);
    if (!existing) {
      spans.set(currency, { from: date, to: date });
    } else {
      if (date < existing.from) existing.from = date;
      if (date > existing.to) existing.to = date;
    }
  }
  return [...spans.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([quoteCurrency, span]) => ({
      quoteCurrency,
      from: span.from,
      to: span.to,
    }));
}

/**
 * Fetches missing rates for the exact currency/date spans a modal preview
 * needs, then calls `onFetched` so the preview refreshes automatically.
 */
export function FetchMissingRatesButton({
  missingRateQuotes,
  disabled,
  onFetched,
}: {
  missingRateQuotes: readonly MissingQuote[];
  disabled?: boolean;
  onFetched: () => void;
}) {
  const { t } = useTranslation();
  const [providerPref] = useSyncedPref('exchange-rates-provider');
  const [runId, setRunId] = useState<string | null>(null);
  const [progress, setProgress] = useState<MissingRatesProgress | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const providerEnabled = (providerPref || DEFAULT_RATE_PROVIDER) !== 'none';
  const ranges = buildRanges(missingRateQuotes, monthUtils.currentDay());

  useEffect(() => {
    if (!runId) return;
    const unlisten = listen('exchange-rates-update', event => {
      if (event.runId !== runId) return;
      setProgress(event);
      if (event.state === 'done' || event.state === 'stopped') {
        setRunId(null);
        if (event.added > 0) {
          setNote(null);
          onFetched();
        } else if (event.state === 'done') {
          setNote(
            event.errors > 0
              ? t('Could not fetch rates from the provider; enter them below.')
              : t(
                  'No rates were published by the provider for those dates; enter them below.',
                ),
          );
        }
      }
    });
    return unlisten;
  }, [runId, onFetched, t]);

  if (!providerEnabled || ranges.length === 0) return null;

  const active =
    runId !== null &&
    (progress === null ||
      progress.state === 'running' ||
      progress.state === 'paused');

  async function start() {
    setNote(null);
    setProgress(null);
    const result = await send('exchange-rates/missing-start', {
      reason: 'manual',
      ranges,
    });
    if ('status' in result) {
      setNote(t('The selected rate provider is not available on this device.'));
      return;
    }
    setRunId(result.runId);
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Button isDisabled={disabled || active} onPress={() => void start()}>
          <Trans>Get missing rates</Trans>
        </Button>
        {active && runId && (
          <>
            <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
              {progress && progress.added > 0 ? (
                <Trans>
                  Fetching rates… ({{ count: progress.added }} added)
                </Trans>
              ) : (
                <Trans>Fetching rates…</Trans>
              )}
            </Text>
            <Button
              variant="bare"
              onPress={() => {
                void send('exchange-rates/missing-stop', { runId });
              }}
            >
              <Trans>Stop</Trans>
            </Button>
          </>
        )}
      </View>
      {note && (
        <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
          {note}
        </Text>
      )}
    </View>
  );
}
