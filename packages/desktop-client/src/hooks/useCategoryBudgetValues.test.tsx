import type { ReactNode } from 'react';

import { initServer } from '@actual-app/core/platform/client/connection';
import { renderHook, waitFor } from '@testing-library/react';
import type { Mock } from 'vitest';

import { TestProviders } from '#mocks';
import { envelopeBudget } from '#spreadsheet/bindings';

import { useCategoryBudgetValues } from './useCategoryBudgetValues';
import { SpreadsheetProvider } from './useSpreadsheet';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

// Built from entries: the bound names share one template type, which an
// object literal would flag as duplicate keys
const cells = new Map<string, number>([
  [envelopeBudget.catBudgeted('food'), 40000],
  [envelopeBudget.catBalance('food'), 12000],
  [envelopeBudget.catGoal('food'), 50000],
  [envelopeBudget.catBudgeted('rent'), 150000],
  [envelopeBudget.catBalance('rent'), 0],
]);

function wrapper({ children }: { children: ReactNode }) {
  return (
    <TestProviders>
      <SpreadsheetProvider>{children}</SpreadsheetProvider>
    </TestProviders>
  );
}

describe('useCategoryBudgetValues', () => {
  let releaseCells: () => void;
  let getCell: Mock<
    (args: {
      sheetName: string;
      name: string;
    }) => Promise<{ name: string; value: number | string }>
  >;

  beforeEach(() => {
    // Hold every cell back until the test releases them
    const cellsReady = new Promise<void>(resolve => {
      releaseCells = resolve;
    });
    getCell = vi.fn(async ({ name }: { sheetName: string; name: string }) => {
      await cellsReady;
      // An empty cell holds no number, like a category without a goal
      return { name, value: cells.get(name) ?? '' };
    });
    initServer({ 'get-cell': getCell });
  });

  it('is not loaded until every cell has answered', async () => {
    const { result } = renderHook(
      () =>
        useCategoryBudgetValues({
          type: 'envelope',
          month: '2026-12',
          categoryIds: ['food', 'rent'],
        }),
      { wrapper },
    );

    await waitFor(() => expect(getCell).toHaveBeenCalledTimes(8));
    expect(result.current.isLoaded).toBe(false);
    expect(result.current.values.size).toBe(0);

    releaseCells();

    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.values.get('food')).toEqual({
      budgeted: 40000,
      balance: 12000,
      goal: 50000,
      longGoal: null,
    });
    expect(result.current.values.get('rent')).toEqual({
      budgeted: 150000,
      balance: 0,
      goal: null,
      longGoal: null,
    });
  });

  it('reads the given month', async () => {
    releaseCells();
    renderHook(
      () =>
        useCategoryBudgetValues({
          type: 'envelope',
          month: '2026-12',
          categoryIds: ['food'],
        }),
      { wrapper },
    );

    await waitFor(() => expect(getCell).toHaveBeenCalled());
    for (const [args] of getCell.mock.calls) {
      expect(args).toMatchObject({ sheetName: 'budget202612' });
    }
  });

  it('reads nothing and counts as loaded while disabled', async () => {
    const { result } = renderHook(
      () =>
        useCategoryBudgetValues({
          type: 'envelope',
          month: '2026-12',
          categoryIds: ['food'],
          enabled: false,
        }),
      { wrapper },
    );

    expect(result.current.isLoaded).toBe(true);
    expect(result.current.values.size).toBe(0);
    await Promise.resolve();
    expect(getCell).not.toHaveBeenCalled();
  });
});
