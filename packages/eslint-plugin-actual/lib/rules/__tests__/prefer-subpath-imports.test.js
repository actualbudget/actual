import path from 'node:path';

import { runClassic } from 'eslint-vitest-rule-tester';

import plugin from '../../index';
const rule = plugin.rules['prefer-subpath-imports'];

// The rule reads the import map from the package.json in this fixture
const inPackage = file =>
  path.join(__dirname, 'fixtures/packages/app/src', file);

const testFile = inPackage('hooks/useFoo.test.ts');
const sourceFile = inPackage('hooks/useBar.ts');

void runClassic(
  'prefer-subpath-imports',
  rule,
  {
    valid: [
      { filename: testFile, code: `import { useFoo } from './useFoo';` },
      { filename: testFile, code: `import { x } from '#components/x';` },
      { filename: testFile, code: `import { x } from '#hooks/nested/x';` },
      { filename: testFile, code: `vi.mock('#components/x');` },
      { filename: testFile, code: `other.mock('#hooks/useFoo');` },
      {
        filename: inPackage('server/payees/app.test.ts'),
        code: `import { x } from '#server/transactions';`,
      },
      { filename: testFile, code: `vi[mock]('#hooks/useFoo');` },
      // Conditional entries pick a different file per platform
      {
        filename: inPackage('other.test.ts'),
        code: `import '#preload';`,
      },
      // Same-folder subpath imports are only disallowed in unit tests
      { filename: sourceFile, code: `import { useFoo } from '#hooks/useFoo';` },
    ],

    invalid: [
      {
        filename: inPackage('server/api.test.ts'),
        code: `import { x } from '#server/transactions';`,
        output: `import { x } from './transactions';`,
        errors: [{ messageId: 'preferRelativeImport' }],
      },
      {
        filename: inPackage('server/transactions/foo.test.ts'),
        code: `import { x } from '#server/transactions';`,
        output: `import { x } from './index';`,
        errors: [{ messageId: 'preferRelativeImport' }],
      },
      {
        filename: sourceFile,
        code: `import { x } from '../components/x';`,
        output: `import { x } from '#components/x';`,
        errors: [{ messageId: 'preferSubpathImport' }],
      },
      {
        filename: testFile,
        code: `import { useFoo } from '#hooks/useFoo';`,
        output: `import { useFoo } from './useFoo';`,
        errors: [{ messageId: 'preferRelativeImport' }],
      },
      {
        filename: testFile,
        code: `vi.mock('#hooks/useFoo', () => ({}));`,
        output: `vi.mock('./useFoo', () => ({}));`,
        errors: [{ messageId: 'preferRelativeImport' }],
      },
      {
        filename: testFile,
        code: `const mod = await import('#hooks/useFoo');`,
        output: `const mod = await import('./useFoo');`,
        errors: [{ messageId: 'preferRelativeImport' }],
      },
    ],
  },
  {
    parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
  },
);
