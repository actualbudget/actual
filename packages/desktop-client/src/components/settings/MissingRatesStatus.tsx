import { useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Input } from '@actual-app/components/input';
import { Select } from '@actual-app/components/select';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { View } from '@actual-app/components/view';
import { listen, send } from '@actual-app/core/platform/client/connection';
import { DEFAULT_RATE_PROVIDER } from '@actual-app/core/shared/exchange-rate';
import type { MissingRatesProgress } from '@actual-app/core/types/models/exchange-rate-history';
import type { TFunction } from 'i18next';

import { LabeledCheckbox } from '#components/forms/LabeledCheckbox';
import type { FxProviderContext } from '#hooks/useFxProviderContext';
import { useGlobalPref } from '#hooks/useGlobalPref';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { saveGlobalPrefs } from '#prefs/prefsSlice';
import { useDispatch } from '#redux';

import { SettingsRow } from './SettingsRow';

function statusText(progress: MissingRatesProgress, t: TFunction): string {
  switch (progress.state) {
    case 'running':
      return t('Updating exchange rates…');
    case 'paused':
      return t('Waiting for the rate provider until {{time}}.', {
        time: new Date(progress.retryAt ?? Date.now()).toLocaleTimeString(),
      });
    case 'done':
      return t(
        'Exchange rates updated: {{added}} added, {{missing}} not published, {{errors}} failed.',
        progress,
      );
    default:
      return t('Exchange rate update stopped.');
  }
}

function providerDescription(provider: string, t: TFunction): string {
  switch (provider) {
    case 'none':
      return t('New rates are not fetched. Rates already saved stay in use.');
    case 'open-exchange-rates':
      return t(
        'Daily rates come from Open Exchange Rates with your App ID, which is kept on this device only. Each day of history uses one request from the monthly allowance of your plan. Open Exchange Rates receives the dates, your App ID and your IP address.',
      );
    case 'frankfurter':
      return t(
        'Daily rates come from the Frankfurter API, a blend of central bank rates, at api.frankfurter.dev or your own Frankfurter server. It receives the currency codes, the dates and your IP address. No sync server is needed.',
      );
    default:
      return t(
        'Daily rates come from the public exchange-api mirrors on jsDelivr and Cloudflare. They receive the currency codes, the dates and your IP address. No sync server is needed.',
      );
  }
}

/** The automation setting, Get missing rates and one compact status line. */
export function MissingRatesStatus({
  fx,
  extraCurrencies,
}: {
  fx: FxProviderContext;
  extraCurrencies?: string[];
}) {
  const { t } = useTranslation();
  const [autoUpdate, setAutoUpdate] = useSyncedPref(
    'exchange-rates-auto-update',
  );
  const [providerPref, setProvider] = useSyncedPref('exchange-rates-provider');
  const provider = providerPref || DEFAULT_RATE_PROVIDER;
  const dispatch = useDispatch();
  const [providerSettings] = useGlobalPref('exchangeRateProviderSettings');
  const ownSettings = providerSettings?.[provider] ?? {};
  const needsAppId = provider === 'open-exchange-rates' && !ownSettings.appId;
  // Saves run one at a time, so two edits never read the same stored map, and
  // Get missing rates waits for them, so a run never uses the previous value.
  const pendingSave = useRef(Promise.resolve());
  // Merge into the stored map, not this window's copy, which another window
  // may have outdated by saving another provider's values.
  const setOwnSetting = (name: string, value: string) => {
    pendingSave.current = pendingSave.current
      .catch(() => undefined)
      .then(async () => {
        const { exchangeRateProviderSettings: saved } =
          await send('load-global-prefs');
        await dispatch(
          saveGlobalPrefs({
            prefs: {
              exchangeRateProviderSettings: {
                ...saved,
                [provider]: { ...saved?.[provider], [name]: value },
              },
            },
          }),
        );
      });
  };
  const [progress, setProgress] = useState<MissingRatesProgress | null>(null);
  // A budget can select a provider this version does not have.
  const [unavailableFor, setUnavailableFor] = useState<string | null>(null);
  const context = fx.context;

  useEffect(() => {
    let cancelled = false;
    setProgress(null);
    void send('exchange-rates/missing-status').then(status => {
      if (!cancelled && status && status.context === context) {
        setProgress(status);
      }
    });
    const unlisten = listen('exchange-rates-update', event => {
      if (event.context === context) setProgress(event);
    });
    return () => {
      cancelled = true;
      unlisten();
    };
  }, [context]);

  const active = progress?.state === 'running' || progress?.state === 'paused';

  return (
    <SettingsRow
      title={t('Fetched rates')}
      description={providerDescription(provider, t)}
      control={
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Select
            aria-label={t('Rate provider')}
            value={provider}
            onChange={setProvider}
            options={[
              ['none', t('None')],
              ['exchange-api', 'exchange-api'],
              ['frankfurter', 'Frankfurter'],
              ['open-exchange-rates', 'Open Exchange Rates'],
            ]}
          />
          {provider !== 'none' && (
            <Button
              isDisabled={active || needsAppId}
              onPress={async () => {
                const requested = provider;
                await pendingSave.current.catch(() => undefined);
                const result = await send('exchange-rates/missing-start', {
                  reason: 'manual',
                  providerId: requested,
                  ...(extraCurrencies?.length ? { extraCurrencies } : {}),
                });
                setUnavailableFor(
                  'status' in result && result.status === 'unavailable'
                    ? requested
                    : null,
                );
              }}
            >
              <Trans>Get missing rates</Trans>
            </Button>
          )}
        </View>
      }
    >
      {provider === 'frankfurter' && (
        <>
          <Input
            type="url"
            aria-label={t('Frankfurter server URL')}
            placeholder="https://api.frankfurter.dev"
            defaultValue={ownSettings.serverUrl ?? ''}
            onUpdate={value => setOwnSetting('serverUrl', value.trim())}
            style={{ maxWidth: 320 }}
          />
          <Text style={styles.smallText}>
            <Trans>
              Optional. Leave this empty to use the public Frankfurter API.
              Enter the URL of your own Frankfurter server to use it on this
              device instead.
            </Trans>
          </Text>
        </>
      )}
      {provider === 'open-exchange-rates' && (
        <Input
          type="password"
          aria-label={t('Open Exchange Rates App ID')}
          placeholder={t('App ID')}
          autoComplete="off"
          defaultValue={ownSettings.appId ?? ''}
          onUpdate={value => setOwnSetting('appId', value.trim())}
          style={{ maxWidth: 320 }}
        />
      )}
      {needsAppId && (
        <Text style={styles.smallText}>
          <Trans>Enter an App ID to fetch rates on this device.</Trans>
        </Text>
      )}
      {provider !== 'none' && (
        <LabeledCheckbox
          id="exchange-rates-auto-update"
          checked={autoUpdate !== 'false'}
          onChange={event =>
            setAutoUpdate(event.currentTarget.checked ? 'true' : 'false')
          }
        >
          <Trans>Fetch missing daily rates automatically</Trans>
        </LabeledCheckbox>
      )}
      {unavailableFor === provider && (
        <Text style={styles.smallText}>
          <Trans>
            The selected rate provider is not available on this device.
          </Trans>
        </Text>
      )}
      <View
        data-testid="exchange-rates-update-status"
        aria-live="polite"
        style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}
      >
        {progress && (
          <Text style={styles.smallText}>{statusText(progress, t)}</Text>
        )}
        {active && progress && (
          <Button
            variant="bare"
            onPress={() => {
              void send('exchange-rates/missing-stop', {
                runId: progress.runId,
              });
            }}
          >
            <Trans>Stop</Trans>
          </Button>
        )}
      </View>
    </SettingsRow>
  );
}
