const { eslintCompatPlugin } = require('@oxlint/plugins');

module.exports = eslintCompatPlugin({
  meta: {
    name: 'eslint-plugin-actual',
  },
  rules: {
    'no-untranslated-strings': require('./rules/no-untranslated-strings'),
    'prefer-trans-over-t': require('./rules/prefer-trans-over-t'),
    typography: require('./rules/typography'),
    'prefer-if-statement': require('./rules/prefer-if-statement'),
    'prefer-logger-over-console': require('./rules/prefer-logger-over-console'),
    'object-shorthand-properties': require('./rules/object-shorthand-properties'),
    'prefer-const': require('./rules/prefer-const'),
    'no-anchor-tag': require('./rules/no-anchor-tag'),
    'no-enum': require('./rules/no-enum'),
    'no-custom-test-suffix': require('./rules/no-custom-test-suffix'),
    'no-use-effect': require('./rules/no-use-effect'),
    'no-react-default-import': require('./rules/no-react-default-import'),
    'prefer-subpath-imports': require('./rules/prefer-subpath-imports'),
    'enforce-boundaries': require('./rules/enforce-boundaries'),
    'no-extraneous-dependencies': require('./rules/no-extraneous-dependencies'),
    'no-color-literals': require('./rules/no-color-literals'),
    'no-raw-color-variables': require('./rules/no-raw-color-variables'),
    'theme-token-roles': require('./rules/theme-token-roles'),
  },
});
