import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createInstance } from 'i18next';

import { peaFrenchTranslations, registerPeaFrenchTranslations } from './fr';

// The PEA strings live in these files; the dashboard menu entry is the only
// PEA string in Overview.tsx, so it is extracted by its PEA mention.
const peaSourceFiles = [
  '../components/reports/reports/PeaCard.tsx',
  '../components/reports/reports/peaDisplay.ts',
  '../components/reports/reports/peaQuotes.ts',
  '../components/settings/PeaSettings.tsx',
];

function extractKeys(source: string): string[] {
  const keys: string[] = [];
  for (const match of source.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/gs)) {
    keys.push(match[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
  }
  for (const match of source.matchAll(/<Trans>([\s\S]*?)<\/Trans>/g)) {
    const text = match[1].replace(/\s+/g, ' ').trim();
    if (text) {
      keys.push(text);
    }
  }
  return keys;
}

function extractPeaKeys(): Set<string> {
  const keys = new Set<string>();
  for (const file of peaSourceFiles) {
    const source = readFileSync(
      path.resolve(import.meta.dirname, file),
      'utf8',
    );
    for (const key of extractKeys(source)) {
      keys.add(key);
    }
  }
  const overview = readFileSync(
    path.resolve(import.meta.dirname, '../components/reports/Overview.tsx'),
    'utf8',
  );
  for (const key of extractKeys(overview)) {
    if (key.includes('PEA')) {
      keys.add(key);
    }
  }
  return keys;
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{(\w+)\}\}/g)].map(match => match[1]).sort();
}

describe('PEA French translations', () => {
  it('covers every PEA string used in the code, with no orphan key', () => {
    const usedKeys = extractPeaKeys();
    expect([...usedKeys].sort()).toEqual(
      Object.keys(peaFrenchTranslations).sort(),
    );
  });

  it('preserves interpolation placeholders and uses straight quotes', () => {
    for (const [key, translation] of Object.entries(peaFrenchTranslations)) {
      expect(placeholders(translation)).toEqual(placeholders(key));
      expect(translation).not.toMatch(/[‘’“”]/);
      expect(translation.length).toBeGreaterThan(0);
    }
  });

  it('renders French in fr and the English key in en, with interpolation', async () => {
    const instance = createInstance();
    await instance.init({
      lng: 'en',
      fallbackLng: false,
      nsSeparator: false,
      keySeparator: false,
      interpolation: { escapeValue: false },
    });
    registerPeaFrenchTranslations(instance);

    expect(instance.t('Total invested')).toBe('Total invested');

    await instance.changeLanguage('fr');
    expect(instance.t('Total invested')).toBe('Montant total placé');
    expect(instance.t('PEA tracking')).toBe('Suivi du PEA');
    expect(
      instance.t(
        'Quantity {{quantity}} · Average cost {{averageCost}} · {{quote}}',
        {
          quantity: '10',
          averageCost: '100.00',
          quote: 'Cours 110.00 (Yahoo Finance)',
        },
      ),
    ).toBe('Quantité 10 · PRU 100.00 · Cours 110.00 (Yahoo Finance)');

    await instance.changeLanguage('en');
    expect(instance.t('Total invested')).toBe('Total invested');
  });

  it('re-applies the overlay after the official bundle loads', async () => {
    const instance = createInstance();
    await instance.init({
      lng: 'fr',
      fallbackLng: false,
      nsSeparator: false,
      keySeparator: false,
      interpolation: { escapeValue: false },
    });
    registerPeaFrenchTranslations(instance);
    expect(instance.t('Save')).toBe('Enregistrer');

    // Simulate the backend delivering the official bundle afterwards.
    instance.addResourceBundle(
      'fr',
      'translation',
      { Save: 'Official wording' },
      true,
      true,
    );
    expect(instance.t('Save')).toBe('Official wording');

    instance.emit('loaded', { fr: ['translation'] });
    expect(instance.t('Save')).toBe('Enregistrer');
  });
});
