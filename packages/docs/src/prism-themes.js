// @ts-check

// Code highlighting colours for the docs site, drawn from the app palette
// (packages/component-library/src/themes/source/palette.ts). Every colour
// keeps at least 4.5:1 against the background of its theme.

/**
 * @typedef {object} CodeColors
 * @property {string} text
 * @property {string} background
 * @property {string} comment
 * @property {string} string
 * @property {string} literal
 * @property {string} keyword
 * @property {string} name
 * @property {string} tag
 * @property {string} punctuation
 */

/**
 * @param {CodeColors} colors
 * @returns {import('prism-react-renderer').PrismTheme}
 */
function createCodeTheme(colors) {
  return {
    plain: {
      color: colors.text,
      backgroundColor: colors.background,
    },
    styles: [
      {
        types: ['comment', 'prolog', 'doctype', 'cdata'],
        style: { color: colors.comment, fontStyle: 'italic' },
      },
      {
        types: ['string', 'attr-value', 'char', 'inserted'],
        style: { color: colors.string },
      },
      {
        types: [
          'number',
          'boolean',
          'constant',
          'symbol',
          'regex',
          'url',
          'entity',
          'variable',
        ],
        style: { color: colors.literal },
      },
      {
        types: ['keyword', 'atrule', 'selector', 'builtin', 'important'],
        style: { color: colors.keyword },
      },
      {
        types: [
          'function',
          'function-variable',
          'class-name',
          'property',
          'attr-name',
        ],
        style: { color: colors.name },
      },
      {
        types: ['tag', 'deleted'],
        style: { color: colors.tag },
      },
      {
        types: ['punctuation', 'operator'],
        style: { color: colors.punctuation },
      },
    ],
  };
}

const light = createCodeTheme({
  text: '#272630',
  background: '#f7fafc', // navy50
  comment: '#486581', // navy600
  string: '#0c6b58', // green800
  literal: '#87540d', // orange800
  keyword: '#7a0ecc', // purple600
  name: '#0b5fa3', // blue800
  tag: '#ab091e', // red700
  punctuation: '#4d5768', // gray500
});

const dark = createCodeTheme({
  text: '#e8ecf0', // gray100
  background: '#242733', // gray700
  comment: '#98a1ae', // gray300
  string: '#65d6ad', // green300
  literal: '#f2d047', // orange400
  keyword: '#b990ff', // purple200
  name: '#8bcafd', // blue200
  tag: '#ff9b9b', // red200
  punctuation: '#bdc5cf', // gray200
});

module.exports = { light, dark };
