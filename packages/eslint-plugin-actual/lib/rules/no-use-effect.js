const EFFECT_HOOKS = new Set(['useEffect', 'useLayoutEffect']);

//------------------------------------------------------------------------------
// Rule Definition
//------------------------------------------------------------------------------

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Forbid React effects in new files',
    },
    fixable: null,
    schema: [],
    messages: {
      noUseEffect:
        'Avoid `{{name}}`. Derive values while rendering, respond to user actions in event handlers, and load data with React Query. To sync with something outside React, use an existing shared hook. See https://react.dev/learn/you-might-not-need-an-effect.',
    },
  },

  createOnce(context) {
    const reactNamespaces = new Set();

    return {
      before() {
        reactNamespaces.clear();
      },

      ImportDeclaration(node) {
        if (node.source.value !== 'react') {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.type !== 'ImportSpecifier') {
            reactNamespaces.add(specifier.local.name);
            continue;
          }

          const name = specifier.imported.name ?? specifier.imported.value;
          if (EFFECT_HOOKS.has(name)) {
            context.report({
              node: specifier,
              messageId: 'noUseEffect',
              data: { name },
            });
          }
        }
      },

      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          reactNamespaces.has(node.object.name) &&
          !node.computed &&
          EFFECT_HOOKS.has(node.property.name)
        ) {
          context.report({
            node,
            messageId: 'noUseEffect',
            data: { name: node.property.name },
          });
        }
      },
    };
  },
};
