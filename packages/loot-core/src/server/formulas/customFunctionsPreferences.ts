import * as asyncStorage from '#platform/server/asyncStorage';
import { aqlQuery } from '#server/aql';
import { getCurrency } from '#shared/currencies';
import type { Currency } from '#shared/currencies';
import type { UserPreferences } from '#shared/formulas/customFunctions';
import { q } from '#shared/query';
import { detectNumberFormat, getNumberFormatDefinition } from '#shared/util';

type FormulaPreferencesOptions = {
  selectedLocale?: string;
  browserLocale?: string;
};

type CurrencySymbolPosition = 'before' | 'after';

const DEFAULT_CURRENCY = getCurrency('USD');
type FormulaPreferenceId =
  | 'flags.currency'
  | 'defaultCurrencyCode'
  | 'numberFormat'
  | 'hideFraction'
  | 'currencySymbolPosition'
  | 'currencySpaceBetweenAmountAndSymbol';

const FORMULA_PREFERENCE_IDS: FormulaPreferenceId[] = [
  'flags.currency',
  'defaultCurrencyCode',
  'numberFormat',
  'hideFraction',
  'currencySymbolPosition',
  'currencySpaceBetweenAmountAndSymbol',
];

function normalizeLocale(locale?: string | null): string | null {
  const normalized = locale?.trim();
  return normalized ? normalized : null;
}

function getCurrencyFromPreference(
  currencyCode: string | null,
): Currency | null {
  if (!currencyCode) {
    return null;
  }

  const currency = getCurrency(currencyCode);
  return currency.code ? currency : null;
}

function getCurrencySymbolPosition(
  value: string | null,
  currency: Currency,
): CurrencySymbolPosition {
  if (value === 'before' || value === 'after') {
    return value;
  }

  return currency.symbolFirst ? 'before' : 'after';
}

const DEFAULT_CURRENCY_SYMBOL_POSITION: CurrencySymbolPosition = 'before';

function getFormulaNumberSettings(locale: string, format?: string | null) {
  const {
    value: numberFormat,
    thousandsSeparator,
    decimalSeparator,
  } = getNumberFormatDefinition(
    format || detectNumberFormat(locale, 'formula'),
  );
  return { numberFormat, thousandsSeparator, decimalSeparator };
}

// Function to load user preferences from the database
// This should be called before formula execution
export async function loadUserPreferencesForFormulas({
  selectedLocale,
  browserLocale,
}: FormulaPreferencesOptions = {}): Promise<UserPreferences> {
  try {
    const preferencesQuery = await aqlQuery(
      q('preferences')
        .filter({ id: { $oneof: FORMULA_PREFERENCE_IDS } })
        .select('*'),
    );

    const preferences: Partial<Record<FormulaPreferenceId, string | null>> = {};
    for (const preference of preferencesQuery.data) {
      preferences[preference.id as FormulaPreferenceId] = preference.value;
    }

    const isCurrencyFeatureEnabled = preferences['flags.currency'] === 'true';
    const currencyCode = preferences.defaultCurrencyCode ?? null;
    const currencyFromPreference = isCurrencyFeatureEnabled
      ? getCurrencyFromPreference(currencyCode)
      : null;

    const hideFraction = preferences.hideFraction === 'true';

    const locale =
      normalizeLocale(selectedLocale) ??
      normalizeLocale(await asyncStorage.getItem('language')) ??
      normalizeLocale(browserLocale) ??
      'en-US';

    const currency = currencyFromPreference ?? DEFAULT_CURRENCY;
    const symbolPositionValue = preferences.currencySymbolPosition ?? null;
    const spaceEnabledValue =
      preferences.currencySpaceBetweenAmountAndSymbol ?? null;
    const shouldUseCurrencyPreferences = currencyFromPreference !== null;

    return {
      currency,
      ...getFormulaNumberSettings(
        locale,
        preferences.numberFormat || currencyFromPreference?.numberFormat,
      ),
      decimalPlaces: hideFraction ? 0 : currency.decimalPlaces,
      locale,
      currencySymbolPosition: shouldUseCurrencyPreferences
        ? getCurrencySymbolPosition(symbolPositionValue, currency)
        : DEFAULT_CURRENCY_SYMBOL_POSITION,
      currencySpaceBetweenAmountAndSymbol: shouldUseCurrencyPreferences
        ? spaceEnabledValue === 'true'
        : false,
    };
  } catch {
    const locale =
      normalizeLocale(selectedLocale) ??
      normalizeLocale(browserLocale) ??
      'en-US';
    const currency = DEFAULT_CURRENCY;
    return {
      currency,
      ...getFormulaNumberSettings(locale),
      decimalPlaces: 2,
      locale,
      currencySymbolPosition: DEFAULT_CURRENCY_SYMBOL_POSITION,
      currencySpaceBetweenAmountAndSymbol: false,
    };
  }
}
