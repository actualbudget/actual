import { describe, expect, it } from 'vitest';

import {
  accountReference,
  budgetQueryDimensions,
  getBudgetCategoryCompletionSection,
  getBudgetDimensionCompletionSection,
  getDynamicReportQueryCompletions,
  getFormulaCategoryForName,
  getFormulaFunctionCatalog,
  getFormulaFunctionCategoryConfig,
  getFormulaFunctionsByMode,
  getFormulaFunctionsForMode,
  getFunctionCompletions,
  getFunctionSignatureCompletionSection,
  getNamedVariableCompletions,
  getRuleFieldCompletions,
  sortFormulaCompletions,
} from './formulaCatalog';

function labels(items: Array<{ label: string }>): string[] {
  return items.map(item => item.label);
}

describe('formulaCatalog', () => {
  it('derives mode availability for every catalog function', () => {
    const catalog = getFormulaFunctionCatalog();
    const functionsByMode = getFormulaFunctionsByMode();
    const availableFunctionNames = new Set([
      ...functionsByMode.query,
      ...functionsByMode.transaction,
    ]);

    for (const [functionName, func] of Object.entries(catalog)) {
      expect(func.modes.length).toBeGreaterThan(0);
      expect(availableFunctionNames.has(functionName)).toBe(true);
    }
  });

  it('does not duplicate function names within a mode', () => {
    for (const functionNames of Object.values(getFormulaFunctionsByMode())) {
      expect(new Set(functionNames).size).toBe(functionNames.length);
    }
  });

  it('keeps report-only query functions out of rule formulas', () => {
    const reportFunctions = getFormulaFunctionsForMode('query');
    const ruleFunctions = getFormulaFunctionsForMode('transaction');

    expect(reportFunctions.QUERY).toBeDefined();
    expect(reportFunctions.QUERY_COUNT).toBeDefined();
    expect(reportFunctions.BUDGET_QUERY).toBeDefined();

    expect(ruleFunctions.QUERY).toBeUndefined();
    expect(ruleFunctions.QUERY_COUNT).toBeUndefined();
  });

  it('keeps shared functions available to reports and rules', () => {
    const reportFunctions = getFormulaFunctionsForMode('query');
    const ruleFunctions = getFormulaFunctionsForMode('transaction');

    for (const functionName of [
      'SUM',
      'FORMATNUMBER',
      'FORMATCURRENCY',
      'INTEGER_TO_AMOUNT',
      'BALANCE_OF',
    ]) {
      expect(reportFunctions[functionName]).toBeDefined();
      expect(ruleFunctions[functionName]).toBeDefined();
    }
  });

  it('has completion and highlighting config for every function category', () => {
    const categoryConfig = getFormulaFunctionCategoryConfig();

    for (const func of Object.values(getFormulaFunctionCatalog())) {
      expect(categoryConfig[func.category]).toEqual(
        expect.objectContaining({
          section: expect.any(String),
          order: expect.any(Number),
          tokenClass: expect.any(String),
        }),
      );
      expect(getFormulaCategoryForName(func.name)).toBe(func.category);
    }
  });

  it('builds rule field completions', () => {
    expect(labels(getRuleFieldCompletions())).toEqual(
      expect.arrayContaining(['amount', 'date', 'notes', 'balance']),
    );
  });

  it('defines budget query dimensions and sorts their sections after function groups', () => {
    expect(budgetQueryDimensions).toEqual([
      'budgeted',
      'spent',
      'balance_start',
      'balance_end',
      'goal',
    ]);

    const sorted = sortFormulaCompletions([
      {
        label: 'BUDGET_QUERY',
        section: getFunctionSignatureCompletionSection(),
      },
      {
        label: 'QUERY',
        section: getFormulaFunctionCategoryConfig().query.section,
      },
      {
        label: 'SUM',
        section: getFormulaFunctionCategoryConfig().math.section,
      },
      {
        label: 'spent',
        section: getBudgetDimensionCompletionSection(),
      },
      {
        label: 'Groceries',
        section: getBudgetCategoryCompletionSection(),
      },
    ]);

    expect(labels(sorted)).toEqual([
      'BUDGET_QUERY',
      'QUERY',
      'SUM',
      'spent',
      'Groceries',
    ]);
  });

  it('builds report query completions from saved query names', () => {
    const completions = getDynamicReportQueryCompletions({
      Expenses: {},
    });
    const spentBudgetQueryLabel =
      'BUDGET_QUERY("spent", QUERY_EXTRACT_CATEGORIES("Expenses"), ' +
      'QUERY_EXTRACT_TIMEFRAME_START("Expenses"), ' +
      'QUERY_EXTRACT_TIMEFRAME_END("Expenses"))';

    expect(labels(completions)).toEqual(
      expect.arrayContaining([
        'QUERY("Expenses")',
        'QUERY_COUNT("Expenses")',
        spentBudgetQueryLabel,
      ]),
    );
  });

  it('sorts named variables above function completions', () => {
    const sorted = sortFormulaCompletions([
      ...getFunctionCompletions(getFormulaFunctionsForMode('query')),
      ...getNamedVariableCompletions({ RESULT: 42 }),
    ]);

    expect(sorted[0].label).toBe('RESULT');
  });
});

it('limits offsets and balances to supported playground groupings', () => {
  const namesBefore = () => [];
  const monthly = getFormulaFunctionsForMode('query', {
    monthly: true,
    namesBefore,
  });
  const categories = getFormulaFunctionsForMode('query', {
    monthly: false,
    namesBefore,
  });
  const card = getFormulaFunctionsForMode('query');
  for (const name of ['QUERY', 'QUERY_COUNT', 'BALANCE_OF']) {
    expect(monthly[name].parameters).toHaveLength(2);
    expect(card[name].parameters).toHaveLength(1);
  }
  expect(categories.BALANCE_OF).toBeUndefined();
  expect(categories.QUERY.parameters).toHaveLength(1);
});
it('uses stable account IDs when a name could resolve to another account', () => {
  const account = { name: 'Savings', id: 'a' };
  expect(accountReference(account, [account])).toBe('Savings');
  expect(
    accountReference(account, [account, { name: 'Other', id: 'Savings' }]),
  ).toBe('a');
  expect(
    accountReference(account, [account, { name: 'Savings', id: 'b' }]),
  ).toBe('a');
});
