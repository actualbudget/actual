import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as asyncStorage from '#platform/server/asyncStorage';
import * as aql from '#server/aql';
import * as db from '#server/db';
import { handlers } from '#server/main';
import { runHandler } from '#server/mutators';
import { Action } from '#server/rules/action';

import {
  ensureFormulaPreferencesLoaded,
  resetFormulaPreferencesCache,
} from './bootstrap';
import { loadUserPreferencesForFormulas } from './customFunctionsPreferences';

function executeFormula(formula: string) {
  const action = new Action('set', 'notes', null, { formula });
  const transaction = { notes: '' };

  action.exec(transaction);

  return transaction.notes;
}

describe('formula preference bootstrap', () => {
  beforeEach(async () => {
    // oxlint-disable-next-line typescript/no-explicit-any
    await (global as any).emptyDatabase()();
    vi.clearAllMocks();
    resetFormulaPreferencesCache();
  });

  it('uses Indian grouping for numbers and currency, including custom separators', async () => {
    await db.update('preferences', {
      id: 'numberFormat',
      value: 'comma-dot-in',
    });
    await ensureFormulaPreferencesLoaded();
    expect(executeFormula('=FORMATNUMBER(12345678, 0, "$")')).toBe(
      '1$23$45$678',
    );
    expect(executeFormula('=FORMATNUMBER(1234567.89, 1, "_", ",")')).toBe(
      '12_34_567,9',
    );
    expect(executeFormula('=FORMATCURRENCY(1234567, "₹", 0, "")')).toBe(
      '₹1234567',
    );
    expect(executeFormula('=FORMATNUMBER(1234567.89)')).toBe('12,34,567.89');
    expect(executeFormula('=FORMATCURRENCY(-1234567.89)')).toBe(
      '-$12,34,567.89',
    );
  });

  it.each([
    ['=FORMATNUMBER(-0, 2)', '0.00'],
    ['=FORMATNUMBER(-0.1, 0)', '0'],
    ['=FORMATCURRENCY(-0.1, "USD", 0)', 'USD0'],
    ['=FORMATNUMBER(1234.5, 2, ".", ",")', '1.234,50'],
    ['=FORMATCURRENCY(-12, "¥", 0, ",", ".", "before", TRUE())', '-¥\u202F12'],
    ['=FORMATCURRENCY(-0.001)', '$0.00'],
    ['=FORMATNUMBER(-0.0001, 3, "_", ",")', '0,000'],
    ['=FORMATNUMBER(1.005, 2)', '1.01'],
    ['=FORMATCURRENCY(-2.675, "USD", 2)', '-USD2.68'],
    ['=FORMATNUMBER(12345.5, 4, "", "::")', '12345::5000'],
    [
      '=FORMATCURRENCY(-12345.5, "₪", 3, "_", ",", "after", TRUE())',
      '-12_345,500\u202f₪',
    ],
  ])('formats rule text for %s', async (formula, expected) => {
    await ensureFormulaPreferencesLoaded();
    expect(executeFormula(formula)).toBe(expected);
  });

  it('uses the currency symbol position unless a preference overrides it', async () => {
    await db.update('preferences', { id: 'flags.currency', value: 'true' });
    await db.update('preferences', { id: 'defaultCurrencyCode', value: 'DKK' });
    expect(
      (await loadUserPreferencesForFormulas()).currencySymbolPosition,
    ).toBe('after');
    await db.update('preferences', {
      id: 'currencySymbolPosition',
      value: 'invalid',
    });
    expect(
      (await loadUserPreferencesForFormulas()).currencySymbolPosition,
    ).toBe('after');
    await db.update('preferences', {
      id: 'currencySymbolPosition',
      value: 'before',
    });
    expect(
      (await loadUserPreferencesForFormulas()).currencySymbolPosition,
    ).toBe('before');
  });

  it('reloads cached user preferences after reset', async () => {
    await ensureFormulaPreferencesLoaded();
    expect(executeFormula('=FORMATNUMBER(1234.5, 2)')).toBe('1,234.50');

    await db.update('preferences', {
      id: 'numberFormat',
      value: 'dot-comma',
    });

    resetFormulaPreferencesCache();
    await ensureFormulaPreferencesLoaded();

    expect(executeFormula('=FORMATNUMBER(1234.5, 2)')).toBe('1.234,50');
  });

  it.each([
    ['en-IN', 'comma-dot-in'],
    ['ar-EG-u-nu-arab', 'comma-dot'],
    ['invalid_locale', 'comma-dot'],
  ])(
    'detects the budget number format for %s',
    async (selectedLocale, expected) => {
      const preferences = await loadUserPreferencesForFormulas({
        selectedLocale,
      });
      expect(preferences.numberFormat).toBe(expected);
      expect(preferences.locale).toBe(selectedLocale);
    },
  );

  it('infers number separators from locale formatting', async () => {
    const preferences = await loadUserPreferencesForFormulas({
      selectedLocale: 'de-DE',
    });

    expect(preferences.numberFormat).toBe('dot-comma');
    expect(preferences.decimalPlaces).toBe(2);
    expect(preferences.thousandsSeparator).toBe('.');
    expect(preferences.decimalSeparator).toBe(',');
  });

  it('loads hidden fraction preference for formula number formatting', async () => {
    await db.update('preferences', {
      id: 'hideFraction',
      value: 'true',
    });

    const preferences = await loadUserPreferencesForFormulas();

    expect(preferences.decimalPlaces).toBe(0);
  });

  it('loads formula preferences with one preferences query', async () => {
    const aqlQuerySpy = vi.spyOn(aql, 'aqlQuery');

    await loadUserPreferencesForFormulas();

    expect(aqlQuerySpy).toHaveBeenCalledTimes(1);
  });

  it('reloads cached user preferences after relevant synced preferences change', async () => {
    await ensureFormulaPreferencesLoaded();
    expect(executeFormula('=FORMATNUMBER(1234.5)')).toBe('1,234.50');

    await runHandler(handlers['preferences/save'], {
      id: 'numberFormat',
      value: 'dot-comma',
    });
    await ensureFormulaPreferencesLoaded();

    expect(executeFormula('=FORMATNUMBER(1234.5)')).toBe('1.234,50');
  });

  it('reloads cached user preferences after hide fraction changes', async () => {
    await ensureFormulaPreferencesLoaded();
    expect(executeFormula('=FORMATNUMBER(1234.5)')).toBe('1,234.50');

    await runHandler(handlers['preferences/save'], {
      id: 'hideFraction',
      value: 'true',
    });
    await ensureFormulaPreferencesLoaded();

    expect(executeFormula('=FORMATNUMBER(1234.5)')).toBe('1,235');
  });

  it('keeps cached user preferences after unrelated synced preferences change', async () => {
    await ensureFormulaPreferencesLoaded();
    await db.update('preferences', {
      id: 'numberFormat',
      value: 'dot-comma',
    });

    await runHandler(handlers['preferences/save'], {
      id: 'dateFormat',
      value: 'dd/MM/yyyy',
    });
    await ensureFormulaPreferencesLoaded();

    expect(executeFormula('=FORMATNUMBER(1234.5, 2)')).toBe('1,234.50');
  });

  it('reloads cached user preferences after language changes', async () => {
    await ensureFormulaPreferencesLoaded();
    expect(executeFormula('=FORMATNUMBER(1234.5, 2)')).toBe('1,234.50');

    await runHandler(handlers['save-global-prefs'], {
      language: 'de-DE',
    });
    vi.mocked(asyncStorage.getItem).mockResolvedValue('de-DE');
    await ensureFormulaPreferencesLoaded();

    expect(vi.mocked(asyncStorage.setItem)).toHaveBeenCalledWith(
      'language',
      'de-DE',
    );
    expect(executeFormula('=FORMATNUMBER(1234.5, 2)')).toBe('1.234,50');
  });
});
