import { defineConfig } from 'vitest/config';

// Backwards compatibility tests: published releases of the API against the
// current build (yarn workspace @actual-app/api test:compat). They need the
// built API and sync server, and install the releases from npm.
export default defineConfig({
  test: {
    include: ['compat/**/*.test.ts'],
    globalSetup: ['./compat/global-setup.ts'],
    // Each test starts several API processes, and each of those logs in,
    // loads a budget and syncs it
    testTimeout: 300_000,
    hookTimeout: 300_000,
    maxConcurrency: 4,
    reporters: process.env.CI
      ? [
          'default',
          [
            'junit',
            {
              outputFile: './test-results/compat-junit.xml',
              suiteName: 'api-compat',
            },
          ],
        ]
      : ['default'],
  },
});
