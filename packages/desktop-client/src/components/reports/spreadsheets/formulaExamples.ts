import type { TimeFrame } from '@actual-app/core/types/models';
import type { TFunction } from 'i18next';

import { accountReference } from '#components/formula/formulaCatalog';
import type { QueryConfig } from '#components/formula/QueryManager';
import type { FormulaChartType } from '#components/reports/graphs/FormulaGraph';
import { getLatestRange } from '#components/reports/reportRanges';

import type { Grouping } from './formulaPreview';

export type FormulaExample = {
  label: string;
  hint: string;
  grouping: Grouping;
  range: TimeFrame;
  queries: Record<string, QueryConfig>;
  source: string;
  plots?: Record<string, FormulaChartType | false>;
  axes?: [string, string];
  treemap?: string;
};

function lastMonths(length: number): TimeFrame {
  const [start, end, mode] = getLatestRange(length - 1);
  return { start, end, mode };
}

function flowQueries() {
  const inflows: QueryConfig = {
    conditions: [{ field: 'amount', type: 'number', op: 'gt', value: 0 }],
    conditionsOp: 'and',
  };
  const outflows: QueryConfig = {
    conditions: [{ field: 'amount', type: 'number', op: 'lt', value: 0 }],
    conditionsOp: 'and',
  };
  return { inflows, outflows };
}

export function cashFlowExample(t: TFunction): FormulaExample {
  return {
    label: t('Monthly cash flow'),
    hint: t(
      'Compare money in and out with the net change. The bars show the difference between the two lines.',
    ),
    grouping: 'month',
    range: lastMonths(12),
    queries: flowQueries(),
    source: `Inflows = QUERY("inflows")
Outflows = -QUERY("outflows")
NetFlow = Inflows - Outflows`,
    plots: { NetFlow: 'bar' },
  };
}

export function formulaExamples(
  t: TFunction,
  account?: { id: string; name: string },
  accounts?: Array<{ id: string; name: string }>,
  expense?: { id: string; name: string },
  categories: Array<{ id: string; is_income?: boolean }> = [],
): FormulaExample[] {
  const { outflows } = flowQueries();
  function categorized(income: boolean): QueryConfig {
    const ids = categories
      .filter(category => Boolean(category.is_income) === income)
      .map(category => category.id);
    return {
      conditions: [{ field: 'category', type: 'id', op: 'oneOf', value: ids }],
      conditionsOp: 'and',
    };
  }
  const examples: FormulaExample[] = [
    cashFlowExample(t),
    {
      label: t('Spending vs income'),
      hint: t(
        'Points above the diagonal mark months when spending exceeded income. The savings rate is #N/A when income is zero.',
      ),
      grouping: 'month',
      range: lastMonths(12),
      queries: { income: categorized(true), expenses: categorized(false) },
      source: `Income = QUERY("income")
Spending = -QUERY("expenses")
Savings = Income - Spending
SavingsRate = IF(Income = 0, NA(), 100 * Savings / Income)`,
      axes: ['Income', 'Spending'],
      plots: { SavingsRate: false },
    },
    {
      label: t('Where the money goes'),
      hint: t(
        'Switch the treemap from Spending to Purchases to see which categories have frequent small payments.',
      ),
      grouping: 'category',
      range: lastMonths(3),
      queries: { outflows },
      source: `Spending = -QUERY("outflows")
Purchases = QUERY_COUNT("outflows")
AveragePayment = IF(Purchases = 0, 0, Spending / Purchases)`,
      treemap: 'Spending',
    },
  ];
  if (expense) {
    examples.push({
      label: t('Budget vs spending ({{name}})', { name: expense.name }),
      hint: t(
        'Bars above the budget line show overspending. Check Remaining in the table or change the category filter.',
      ),
      grouping: 'month',
      range: lastMonths(12),
      queries: {
        expenses: {
          conditions: [
            { field: 'category', type: 'id', op: 'is', value: expense.id },
          ],
          conditionsOp: 'and',
        },
      },
      source: `Budgeted = BUDGET_QUERY("budgeted",
  QUERY_EXTRACT_CATEGORIES("expenses"),
  QUERY_EXTRACT_TIMEFRAME_START("expenses"),
  QUERY_EXTRACT_TIMEFRAME_END("expenses"))
Spending = -QUERY("expenses")
Remaining = Budgeted - Spending`,
      plots: { Spending: 'bar', Remaining: false },
    });
  }
  if (account) {
    const reference = accountReference(account, accounts ?? []);
    examples.push({
      label: t('Balance changes ({{name}})', { name: account.name }),
      hint: t(
        "The points show each month's change in balance. The previous balance comes from one month before each observation, even at the start of the chart.",
      ),
      grouping: 'month',
      range: lastMonths(12),
      queries: {},
      source: `Closing = BALANCE_OF("${reference}")
Previous = BALANCE_OF("${reference}", -1)
Change = Closing - Previous`,
      plots: { Closing: false, Previous: false, Change: 'points' },
    });
  }
  return examples;
}
