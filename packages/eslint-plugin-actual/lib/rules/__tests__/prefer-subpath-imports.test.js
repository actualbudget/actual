import { runClassic } from 'eslint-vitest-rule-tester';

import plugin from '../../index';
const rule = plugin.rules['prefer-subpath-imports'];

const testFile = 'packages/desktop-client/src/hooks/useFoo.test.ts';
const sourceFile = 'packages/desktop-client/src/hooks/useBar.ts';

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
      // Same-folder subpath imports are only disallowed in unit tests
      { filename: sourceFile, code: `import { useFoo } from '#hooks/useFoo';` },
    ],

    invalid: [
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
