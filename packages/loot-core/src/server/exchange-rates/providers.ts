import * as asyncStorage from '#platform/server/asyncStorage';
import type { ExchangeRateProviderSettings } from '#types/prefs';

import { EXCHANGE_API, lookupExchangeApi } from './exchange-api';
import {
  FRANKFURTER,
  lookupFrankfurter,
  lookupRangeFrankfurter,
} from './frankfurter';
import {
  lookupOpenExchangeRates,
  OPEN_EXCHANGE_RATES,
} from './open-exchange-rates';
import type { ProviderSettingValues, RateProvider } from './rate-provider';

const BUILT_IN: RateProvider[] = [
  { ...EXCHANGE_API, lookup: lookupExchangeApi },
  {
    ...FRANKFURTER,
    lookup: lookupFrankfurter,
    lookupRange: lookupRangeFrankfurter,
  },
  { ...OPEN_EXCHANGE_RATES, lookup: lookupOpenExchangeRates },
];

export type ReadyProvider = {
  provider: RateProvider;
  settings: ProviderSettingValues;
};

/**
 * The declared settings this provider has on this device, read only from its
 * own entry. Null while a required one is empty.
 */
export function providerSettings(
  provider: RateProvider,
  stored: ExchangeRateProviderSettings | undefined,
): ProviderSettingValues | null {
  const own = stored?.[provider.id];
  const values: { [name: string]: string } = {};
  for (const { name, required } of provider.settings ?? []) {
    const value = own?.[name];
    const text = typeof value === 'string' ? value.trim() : '';
    if (text) values[name] = text;
    else if (required) return null;
  }
  return values;
}

/**
 * The built-in provider for a provider setting, with its settings from this
 * device. Null for `none`, an unknown id or a required setting left empty.
 */
export async function readyProvider(id: string): Promise<ReadyProvider | null> {
  const provider = BUILT_IN.find(candidate => candidate.id === id);
  if (!provider) return null;
  const settings = providerSettings(
    provider,
    await asyncStorage.getItem('exchange-rate-provider-settings'),
  );
  return settings ? { provider, settings } : null;
}
