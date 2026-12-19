import type { ReactNode } from 'react';

import { initServer } from '@actual-app/core/platform/client/connection';
import { act, renderHook, waitFor } from '@testing-library/react';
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

  it('ignores reads that answer after their month is left', async () => {
    // Only November's reads are held back
    let releaseNovember: () => void = vi.fn();
    const novemberReady = new Promise<void>(resolve => {
      releaseNovember = resolve;
    });
    getCell.mockImplementation(async ({ sheetName, name }) => {
      if (sheetName === 'budget202611') {
        await novemberReady;
      }
      return { name, value: cells.get(name) ?? '' };
    });

    const { result, rerender } = renderHook(
      ({ month }) => {
        // Another view keeps showing November, as the desktop budget shows
        // several months side by side, so its reads still answer late
        useCategoryBudgetValues({
          type: 'envelope',
          month: '2026-11',
          categoryIds: ['food'],
        });
        return useCategoryBudgetValues({
          type: 'envelope',
          month,
          categoryIds: ['food'],
        });
      },
      { wrapper, initialProps: { month: '2026-11' } },
    );
    await waitFor(() => expect(getCell).toHaveBeenCalled());

    rerender({ month: '2026-12' });
    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    // November answers late, after December has loaded
    await act(async () => {
      releaseNovember();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(result.current.isLoaded).toBe(true);
    expect(result.current.values.get('food')?.balance).toBe(12000);
  });

  it('forgets a month once it is left, so coming back reads it afresh', async () => {
    // December answers at once; November never does
    const never = new Promise<void>(resolve => {
      void resolve;
    });
    getCell.mockImplementation(async ({ sheetName, name }) => {
      if (sheetName === 'budget202611') {
        await never;
      }
      return { name, value: cells.get(name) ?? '' };
    });
    const renders: Array<{ month: string; isLoaded: boolean }> = [];

    const { result, rerender } = renderHook(
      ({ month }) => {
        const budgetValues = useCategoryBudgetValues({
          type: 'envelope',
          month,
          categoryIds: ['food'],
        });
        renders.push({ month, isLoaded: budgetValues.isLoaded });
        return budgetValues;
      },
      { wrapper, initialProps: { month: '2026-12' } },
    );
    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    // Leave for November and come back before it loads
    rerender({ month: '2026-11' });
    renders.length = 0;
    rerender({ month: '2026-12' });

    // December's old values are not trusted on the way back
    expect(renders[0]).toEqual({ month: '2026-12', isLoaded: false });
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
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
