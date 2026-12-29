import type { QueryConfig } from '#components/formula/QueryManager';

type Example = {
  source: string;
  grouping: 'month' | 'category';
  queries: Record<string, QueryConfig>;
};

export const cashFlow: Example = {
  grouping: 'month',
  queries: { inflows: {}, outflows: {} },
  source: `Inflows = QUERY("inflows")
Outflows = -QUERY("outflows")
NetFlow = Inflows - Outflows`,
};

export const savingsRate: Example = {
  grouping: 'month',
  queries: { income: {}, expenses: {} },
  source: `Income = QUERY("income")
Spending = -QUERY("expenses")
Savings = Income - Spending
SavingsRate = IF(Income = 0, NA(), 100 * Savings / Income)`,
};

export const purchases: Example = {
  grouping: 'category',
  queries: { outflows: {} },
  source: `Spending = -QUERY("outflows")
Purchases = QUERY_COUNT("outflows")
AveragePayment = IF(Purchases = 0, 0, Spending / Purchases)`,
};

export const monthlyBudget: Example = {
  grouping: 'month',
  queries: {
    expenses: {
      conditions: [{ field: 'category', type: 'id', op: 'is', value: 'food' }],
      conditionsOp: 'and',
    },
  },
  source: `Budgeted = BUDGET_QUERY("budgeted",
  QUERY_EXTRACT_CATEGORIES("expenses"),
  QUERY_EXTRACT_TIMEFRAME_START("expenses"),
  QUERY_EXTRACT_TIMEFRAME_END("expenses"))
Spending = -QUERY("expenses")
Remaining = Budgeted - Spending`,
};

export const balanceChange: Example = {
  grouping: 'month',
  queries: {},
  source: `Closing = BALANCE_OF("Savings")
Previous = BALANCE_OF("Savings", -1)
Change = Closing - Previous`,
};
