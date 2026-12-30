import { runClassic } from 'eslint-vitest-rule-tester';

import plugin from '../../index';

const rule = plugin.rules['no-custom-test-suffix'];
const code = 'const a = 1;';

void runClassic(
  'no-custom-test-suffix',
  rule,
  {
    valid: [
      { code, filename: 'query.test.ts' },
      { code, filename: 'Query.test.tsx' },
      { code, filename: 'query.spec.js' },
      { code, filename: 'util.web.test.ts' },
      { code, filename: 'util.electron.test.ts' },
      { code, filename: 'util.api.test.ts' },
      { code, filename: 'accounts.mobile.test.ts' },
      { code, filename: 'query-database.test.ts' },
      // Not a test file
      { code, filename: 'vitest.web.config.ts' },
    ],
    invalid: [
      {
        code,
        filename: 'Query.import.test.tsx',
        errors: [{ messageId: 'customSuffix' }],
      },
      {
        code,
        filename: 'fetch.integration.spec.js',
        errors: [{ messageId: 'customSuffix' }],
      },
      {
        code,
        filename: 'util.import.web.test.ts',
        errors: [{ messageId: 'customSuffix' }],
      },
    ],
  },
  {
    parserOptions: { ecmaVersion: 2020, sourceType: 'module' },
  },
);
