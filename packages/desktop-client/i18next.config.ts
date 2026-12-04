import { defineConfig } from 'i18next-cli';

// oxlint-disable-next-line import/no-default-export
export default defineConfig({
  locales: ['en'],
  extract: {
    input: [
      'src/**/*.{js,jsx,ts,tsx}',
      '../loot-core/src/**/*.{js,jsx,ts,tsx}',
    ],
    output: 'locale/{{language}}.json',
    keySeparator: false,
    nsSeparator: false,
    // Must mirror `react.transSupportBasicHtmlNodes: false` in src/i18n.ts,
    // otherwise <Trans> keys would not match what the app looks up.
    transKeepBasicHtmlNodesFor: [],
  },
});
