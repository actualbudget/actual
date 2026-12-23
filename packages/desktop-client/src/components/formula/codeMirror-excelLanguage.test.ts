import { describe, expect, it } from 'vitest';

import {
  excelFormulaLanguage,
  getFormulaStringCompletionEdit,
} from './codeMirror-excelLanguage';

describe('getFormulaStringCompletionEdit', () => {
  it('completes formula string values with or without existing quotes', () => {
    expect(
      getFormulaStringCompletionEdit({
        value: 'spent',
        hasOpeningQuote: false,
        hasClosingQuote: false,
      }),
    ).toEqual({ text: '"spent"', offsetClosingQuote: 0 });

    expect(
      getFormulaStringCompletionEdit({
        value: 'spent',
        hasOpeningQuote: true,
        hasClosingQuote: false,
      }),
    ).toEqual({ text: 'spent"', offsetClosingQuote: 0 });

    expect(
      getFormulaStringCompletionEdit({
        value: 'spent',
        hasOpeningQuote: true,
        hasClosingQuote: true,
      }),
    ).toEqual({ text: 'spent"', offsetClosingQuote: 1 });
  });
});

describe('formula highlighting', () => {
  it('keeps mixed-case calculation names together in declarations and references', () => {
    const source = 'SavingsRate = NetFlow / Inflows * 100';
    const tree = excelFormulaLanguage.parser.parse(source);
    for (const name of ['SavingsRate', 'NetFlow', 'Inflows']) {
      const from = source.indexOf(name);
      const token = tree.resolve(from, 1);
      expect(source.slice(token.from, token.to)).toBe(name);
    }
  });
});
