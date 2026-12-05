import { defineConfig } from 'i18next-cli';

// oxlint-disable-next-line import/no-default-export
export default defineConfig({
  locales: ['en'],
  extract: {
    input: [
      'src/**/*.{js,jsx,ts,tsx}',
      '../loot-core/src/**/*.{js,jsx,ts,tsx}',
    ],
    // Strings in tests are never shown to users, so keep them out of the
    // catalog that translators work on.
    ignore: [
      '**/*.test.{js,jsx,ts,tsx}',
      '**/__mocks__/**',
      '**/__tests__/**',
      '../loot-core/**/*.test.{js,jsx,ts,tsx}',
      '../loot-core/**/__mocks__/**',
      '../loot-core/**/__tests__/**',
    ],
    output: 'locale/{{language}}.json',
    keySeparator: false,
    nsSeparator: false,
    // Must mirror `react.transSupportBasicHtmlNodes: false` in src/i18n.ts,
    // otherwise <Trans> keys would not match what the app looks up.
    transKeepBasicHtmlNodesFor: [],
  },
});
