import { createBudgetQueryPrefetchKey } from '@actual-app/core/shared/formulas/customFunctions';
import { afterEach, expect, it, vi } from 'vitest';

import { clearServer, initServer } from '#mocks/connection';

import { createFormulaQueryContext } from './formulaEngine';
import { prefetchBudgetQueries } from './formulaQueries';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

afterEach(clearServer);

const request = {
  dimension: 'budgeted',
  categoryIds: ['food', 'rent'],
  startMonth: '2026-01',
  endMonth: '2026-02',
};

it('shares budget months across dimensions and passes but reloads them for a new evaluation', async () => {
  const january = [
    { name: 'budget-food', value: 123 },
    { name: 'budget-rent', value: 10000 },
    { name: 'budget-other', value: 999 },
  ];
  const february = [
    { name: 'budget-food', value: 234 },
    { name: 'budget-rent', value: 10000 },
    { name: 'sum-amount-food', value: -345 },
  ];
  const load = vi
    .fn()
    .mockResolvedValueOnce(january)
    .mockResolvedValueOnce(february)
    .mockResolvedValueOnce([{ name: 'sum-amount-food', value: -456 }]);
  initServer({ 'envelope-budget-month': load });
  const context = createFormulaQueryContext();
  const key = createBudgetQueryPrefetchKey(request);
  context.budgetQueryRequests.set(key, request);
  await prefetchBudgetQueries(context);
  expect(context.budgetQueryPrefetch.get(key)).toBe(203.57);

  const spent = { ...request, dimension: 'spent', startMonth: '2026-02' };
  const spentKey = createBudgetQueryPrefetchKey(spent);
  context.budgetQueryRequests.clear();
  context.budgetQueryRequests.set(spentKey, spent);
  await prefetchBudgetQueries(context);
  expect(context.budgetQueryPrefetch.get(spentKey)).toBe(-3.45);
  expect(load.mock.calls).toEqual([
    [{ month: '2026-01' }],
    [{ month: '2026-02' }],
  ]);

  const next = createFormulaQueryContext();
  next.budgetQueryRequests.set(spentKey, spent);
  await prefetchBudgetQueries(next);
  expect(next.budgetQueryPrefetch.get(spentKey)).toBe(-4.56);
  expect(load).toHaveBeenCalledTimes(3);
});

it('allows a failed month to be retried in the same context', async () => {
  const load = vi
    .fn()
    .mockRejectedValueOnce(new Error('Unavailable'))
    .mockResolvedValue([]);
  initServer({ 'envelope-budget-month': load });
  const context = createFormulaQueryContext();
  const key = createBudgetQueryPrefetchKey(request);
  context.budgetQueryRequests.set(key, request);
  await prefetchBudgetQueries(context);
  expect(context.budgetQueryErrors.get(key)).toBe('Unavailable');
  await prefetchBudgetQueries(context);
  expect(context.budgetQueryErrors.has(key)).toBe(false);
  expect(context.budgetQueryPrefetch.get(key)).toBe(0);
});
