import { createBudgetQueryPrefetchKey } from '@actual-app/core/shared/formulas/customFunctions';
import { expect, it } from 'vitest';

import { createFormulaQueryContext } from './formulaEngine';
import { prefetchBudgetQueries } from './formulaQueries';

it('sums the selected categories across inclusive months in currency units and isolates executions', async () => {
  const context = createFormulaQueryContext();
  const request = {
    dimension: 'budgeted',
    categoryIds: ['food', 'rent'],
    startMonth: '2026-01',
    endMonth: '2026-02',
  };
  const key = createBudgetQueryPrefetchKey(request);
  context.budgetQueryRequests.set(key, request);
  await prefetchBudgetQueries(context, async month => [
    { name: 'budget-food', value: month === '2026-01' ? 123 : 234 },
    { name: 'budget-rent', value: 10000 },
    { name: 'budget-other', value: 999 },
  ]);
  expect(context.budgetQueryPrefetch.get(key)).toBe(203.57);
  expect(createFormulaQueryContext().budgetQueryPrefetch.size).toBe(0);
});
