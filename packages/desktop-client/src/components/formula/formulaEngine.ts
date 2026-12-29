import type { FormulaQueryContext } from '@actual-app/core/shared/formulas/customFunctions';
import { HyperFormula } from 'hyperformula';
import type { CellValue, DetailedCellError } from 'hyperformula';

import { bootstrapHyperFormula } from '#util/bootstrapHyperFormula';

bootstrapHyperFormula();

export type BudgetMonthData = Array<{
  name: string;
  value: string | number | boolean;
}>;

export type FormulaExecutionContext = Required<FormulaQueryContext> & {
  budgetMonths: Map<string, BudgetMonthData>;
};

export function createFormulaQueryContext(): FormulaExecutionContext {
  return {
    queryNames: new Set(),
    queryCountNames: new Set(),
    queryExtractCategoryNames: new Set(),
    queryExtractTimeframeStartNames: new Set(),
    queryExtractTimeframeEndNames: new Set(),
    balanceOfNames: new Set(),
    budgetQueryRequests: new Map(),
    budgetMonths: new Map(),
    querySumPrefetch: new Map(),
    queryCountPrefetch: new Map(),
    queryExtractCategoriesPrefetch: new Map(),
    queryExtractTimeframeStartPrefetch: new Map(),
    queryExtractTimeframeEndPrefetch: new Map(),
    balanceOfPrefetch: new Map(),
    budgetQueryPrefetch: new Map(),
    budgetQueryErrors: new Map(),
  };
}

export function isHyperFormulaError(
  value: CellValue | undefined,
): value is DetailedCellError {
  return value !== null && typeof value === 'object';
}

function createFormulaEngine(
  formulaQueryContext: FormulaQueryContext,
  locale: string,
) {
  return HyperFormula.buildEmpty({
    licenseKey: 'gpl-v3',
    language: 'enUS',
    localeLang: locale,
    dateFormats: ['DD/MM/YYYY', 'YYYY-MM-DD', 'YYYY/MM/DD'],
    context: {
      formulaQuery: formulaQueryContext,
    },
  });
}

export function createCardFormulaEvaluator(locale: string) {
  const context = createFormulaQueryContext();
  const engine = createFormulaEngine(context, locale);
  const sheet = engine.getSheetId(engine.addSheet('Sheet1'));
  if (sheet === undefined) {
    engine.destroy();
    throw new Error('Failed to create sheet');
  }
  const cell = { sheet, col: 0, row: 0 };
  return {
    context,
    addVariables(variables: Record<string, number | string>) {
      for (const [name, value] of Object.entries(variables)) {
        engine.addNamedExpression(
          name,
          typeof value === 'number' ? value : String(value),
        );
      }
    },
    evaluate(formula: string): CellValue {
      // Clear A1 so identical formulas read newly prefetched data on each pass.
      engine.setCellContents(cell, [[null]]);
      engine.setCellContents(cell, [[formula]]);
      return engine.getCellValue(cell);
    },
    destroy() {
      engine.destroy();
    },
  };
}

export function createNamedFormulaEvaluator(
  context: FormulaQueryContext,
  locale: string,
) {
  const engine = createFormulaEngine(context, locale);
  engine.addSheet('Preview');

  return {
    validateFormula(expression: string) {
      return engine.validateFormula(expression);
    },
    evaluate(expressions: readonly { name: string; expression: string }[]) {
      const names: string[] = [];
      try {
        return expressions.map(({ name, expression }) => {
          engine.addNamedExpression(name, expression);
          names.push(name);
          return engine.getNamedExpressionValue(name);
        });
      } finally {
        // Query inputs can change between evaluations outside the dependency graph.
        for (const name of names.reverse()) {
          engine.removeNamedExpression(name);
        }
      }
    },
    destroy() {
      engine.destroy();
    },
  };
}
