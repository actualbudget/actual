import { describe, expect, it } from 'vitest';

import {
  createFormulaQueryContext,
  createNamedFormulaEvaluator,
  isHyperFormulaError,
} from './formulaEngine';

describe('named formula evaluation', () => {
  it('resolves dependencies using the current query inputs on each evaluation', () => {
    const context = createFormulaQueryContext();
    const evaluator = createNamedFormulaEvaluator(context, 'en-US');
    const expressions = [
      { name: 'IncomeTotal', expression: '=QUERY("Income")' },
      { name: 'Doubled', expression: '=IncomeTotal*2' },
    ];
    try {
      expect(evaluator.validateFormula('=1+')).toBe(false);
      context.querySumPrefetch.set('Income', 12);
      expect(evaluator.evaluate(expressions)).toEqual([12, 24]);
      context.querySumPrefetch.set('Income', 5);
      expect(evaluator.evaluate(expressions)).toEqual([5, 10]);
    } finally {
      evaluator.destroy();
    }
  });

  it('cleans up partially registered names and preserves cell errors', () => {
    const evaluator = createNamedFormulaEvaluator(
      createFormulaQueryContext(),
      'en-US',
    );
    const entry = { name: 'Ratio', expression: '=1/0' };
    try {
      expect(() => evaluator.evaluate([entry, entry])).toThrow();
      const [value] = evaluator.evaluate([entry]);
      expect(isHyperFormulaError(value)).toBe(true);
      expect(value).toMatchObject({ type: 'DIV_BY_ZERO', value: '#DIV/0!' });
    } finally {
      evaluator.destroy();
    }
  });
});
