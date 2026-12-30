const path = require('path');

// Platform builds, plus `mobile` for e2e tests.
const ALLOWED_SUFFIXES = ['web', 'electron', 'api', 'mobile'];

const TEST_FILE =
  /^(?<name>[^.]+)\.(?<suffix>.+)\.(?:test|spec)\.[cm]?[jt]sx?$/;

//------------------------------------------------------------------------------
// Rule Definition
//------------------------------------------------------------------------------

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Forbid made-up suffixes in test file names',
    },
    fixable: null,
    schema: [],
    messages: {
      customSuffix:
        'Do not add `.{{suffix}}` to a test file name. Put these tests in the main `{{name}}` test file (rename it to `.tsx` if it needs JSX). Only {{allowed}} are allowed before `.test`.',
    },
  },

  createOnce(context) {
    return {
      Program(node) {
        const match = TEST_FILE.exec(path.basename(context.filename));
        if (!match || ALLOWED_SUFFIXES.includes(match.groups.suffix)) {
          return;
        }

        context.report({
          node,
          messageId: 'customSuffix',
          data: {
            name: match.groups.name,
            suffix: match.groups.suffix,
            allowed: ALLOWED_SUFFIXES.map(suffix => `\`.${suffix}\``).join(
              ', ',
            ),
          },
        });
      },
    };
  },
};
