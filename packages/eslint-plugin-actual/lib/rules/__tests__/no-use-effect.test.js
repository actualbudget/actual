import { runClassic } from 'eslint-vitest-rule-tester';

import plugin from '../../index';

const rule = plugin.rules['no-use-effect'];
const errors = [{ messageId: 'noUseEffect' }];

void runClassic(
  'no-use-effect',
  rule,
  {
    valid: [
      `import { useState, useEffectEvent } from 'react';`,
      `import { useEffect } from './effects';`,
      `import * as React from 'react'; React.useState(0);`,
      `import * as effects from './effects'; effects.useEffect(() => {});`,
    ],
    invalid: [
      { code: `import { useEffect } from 'react';`, errors },
      { code: `import { useState, useLayoutEffect } from 'react';`, errors },
      { code: `import { useEffect as effect } from 'react';`, errors },
      {
        code: `import * as React from 'react'; React.useEffect(() => {});`,
        errors,
      },
    ],
  },
  {
    parserOptions: { ecmaVersion: 2020, sourceType: 'module' },
  },
);
