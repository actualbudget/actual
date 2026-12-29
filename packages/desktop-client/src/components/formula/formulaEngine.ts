import type { FormulaQueryContext } from '@actual-app/core/shared/formulas/customFunctions';
import { HyperFormula } from 'hyperformula';
import type { CellValue, DetailedCellError } from 'hyperformula';

import { bootstrapHyperFormula } from '#util/bootstrapHyperFormula';

bootstrapHyperFormula();

type FormulaCellValue = number | string | boolean | null;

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

export function evaluateFormulaWithContext({
  formula,
  formulaQueryContext,
  locale,
  namedExpressions,
  throwOnCellError = true,
}: {
  formula: string;
  formulaQueryContext: FormulaQueryContext;
  locale: unknown;
  namedExpressions?: Record<string, number | string>;
  throwOnCellError?: boolean;
}): FormulaCellValue {
  let hfInstance: ReturnType<typeof HyperFormula.buildEmpty> | null = null;

  try {
    hfInstance = createFormulaEngine(
      formulaQueryContext,
      typeof locale === 'string' ? locale : 'en-US',
    );

    const sheetName = hfInstance.addSheet('Sheet1');
    const sheetId = hfInstance.getSheetId(sheetName);

    if (sheetId === undefined) {
      throw new Error('Failed to create sheet');
    }

    if (namedExpressions) {
      for (const [name, value] of Object.entries(namedExpressions)) {
        hfInstance.addNamedExpression(
          name,
          typeof value === 'number' ? value : String(value),
        );
      }
    }

    hfInstance.setCellContents({ sheet: sheetId, col: 0, row: 0 }, [[formula]]);

    const cellValue = hfInstance.getCellValue({
      sheet: sheetId,
      col: 0,
      row: 0,
    });

    if (isHyperFormulaError(cellValue)) {
      if (throwOnCellError) {
        throw new Error(`Formula error: ${cellValue.type}`);
      }
      return null;
    }

    return cellValue;
  } finally {
    hfInstance?.destroy();
  }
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
