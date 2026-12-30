import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { initServer } from '@actual-app/core/platform/client/connection';
import type { CategoryGroupEntity } from '@actual-app/core/types/models';
import { act, renderHook, waitFor } from '@testing-library/react';

import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { useCoveringCategoryGroups } from './useCoveringCategoryGroups';
import { SpreadsheetProvider, useSpreadsheet } from './useSpreadsheet';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

function makeGroup(
  id: string,
  categoryIds: string[],
  options: Partial<CategoryGroupEntity> = {},
): CategoryGroupEntity {
  return {
    id,
    name: id,
    categories: categoryIds.map(categoryId => ({
      id: categoryId,
      name: categoryId,
      group: id,
      hidden: categoryId.startsWith('hidden'),
    })),
    ...options,
  };
}

const groups = [
  makeGroup('usual', ['food', 'gift', 'hidden-fun']),
  makeGroup('bills', ['power', 'water']),
  makeGroup('hidden-group', ['old'], { hidden: true }),
  makeGroup('income', ['salary'], { is_income: true }),
];

let requestedCells = new Set<string>();

function renderCoveringGroups(
  balances: Record<string, number>,
  props: Partial<Parameters<typeof useCoveringCategoryGroups>[0]> = {},
  {
    delays = {},
    observedCell,
  }: {
    delays?: Record<string, Promise<void>>;
    observedCell?: { sheetName: string; name: string };
  } = {},
) {
  requestedCells = new Set();
  initServer({
    'get-categories': async () => ({
      grouped: groups,
      list: groups.flatMap(group => group.categories ?? []),
    }),
    'get-cell': async ({ sheetName, name }) => {
      const cell = `${sheetName}!${name}`;
      requestedCells.add(cell);
      await delays[cell];
      return { name: cell, value: balances[cell] ?? null };
    },
  });
  const queryClient = createTestQueryClient();
  const store = configureTestAppStore({ queryClient });
  return renderHook(
    ({ month }) => {
      const spreadsheet = useSpreadsheet();
      useEffect(
        () =>
          observedCell &&
          spreadsheet.bind(observedCell.sheetName, observedCell.name, vi.fn()),
        [spreadsheet],
      );
      return useCoveringCategoryGroups({
        showToBeBudgeted: true,
        ...props,
        month,
      });
    },
    {
      initialProps: { month: '2024-01' },
      wrapper: ({ children }: { children: ReactNode }) => (
        <TestProviders queryClient={queryClient} store={store}>
          <SpreadsheetProvider>{children}</SpreadsheetProvider>
        </TestProviders>
      ),
    },
  );
}

type Result = ReturnType<typeof useCoveringCategoryGroups>;

function listed({ categoryGroups }: Result) {
  return categoryGroups.map(
    group => `${group.id}: ${group.categories?.map(({ id }) => id).join(', ')}`,
  );
}

describe('useCoveringCategoryGroups', () => {
  it('lists only visible expense categories with money available', async () => {
    const { result } = renderCoveringGroups({
      'budget202401!to-budget': 100,
      'budget202401!leftover-food': 1,
      'budget202401!leftover-gift': 0,
      'budget202401!leftover-hidden-fun': 500,
      'budget202401!leftover-power': -500,
      'budget202401!leftover-old': 500,
      'budget202401!leftover-salary': 500,
    });

    expect(result.current).toEqual({ categoryGroups: [], isLoading: true });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(listed(result.current)).toEqual([
      'to-budget: to-budget',
      'usual: food',
    ]);
  });

  it('leaves out the category to cover, and To Budget when it is empty', async () => {
    const { result } = renderCoveringGroups(
      {
        'budget202401!to-budget': 0,
        'budget202401!leftover-food': 500,
        'budget202401!leftover-water': 500,
      },
      { categoryId: 'food' },
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(listed(result.current)).toEqual(['bills: water']);
  });

  it('does not offer To Budget when it is what needs covering', async () => {
    const { result } = renderCoveringGroups(
      { 'budget202401!to-budget': 500, 'budget202401!leftover-food': 500 },
      { showToBeBudgeted: false },
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(listed(result.current)).toEqual(['usual: food']);
  });

  it('is empty when nothing has money available', async () => {
    const { result } = renderCoveringGroups({});

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.categoryGroups).toEqual([]);
  });

  it('uses the balances of the month it is given', async () => {
    const { result, rerender } = renderCoveringGroups({
      'budget202401!leftover-food': 500,
      'budget202402!leftover-gift': 500,
    });
    await waitFor(() =>
      expect(listed(result.current)).toEqual(['usual: food']),
    );

    rerender({ month: '2024-02' });

    expect(result.current.isLoading).toBe(true);
    await waitFor(() =>
      expect(listed(result.current)).toEqual(['usual: gift']),
    );
  });

  it('ignores a balance of the previous month that arrives late', async () => {
    let sendLateBalance: () => void = vi.fn();
    const isLate = new Promise<void>(resolve => {
      sendLateBalance = resolve;
    });
    const { result, rerender } = renderCoveringGroups(
      { 'budget202402!leftover-gift': 500 },
      {},
      {
        delays: { 'budget202401!leftover-food': isLate },
        // Another view that still shows the previous month
        observedCell: { sheetName: 'budget202401', name: 'leftover-food' },
      },
    );
    await waitFor(() =>
      expect(requestedCells).toContain('budget202401!leftover-gift'),
    );
    rerender({ month: '2024-02' });
    await waitFor(() =>
      expect(listed(result.current)).toEqual(['usual: gift']),
    );

    await act(async () => {
      sendLateBalance();
      await isLate;
    });
    // Let the late balance reach the hook
    await act(() => new Promise(resolve => setTimeout(resolve, 10)));

    expect(result.current.isLoading).toBe(false);
    expect(listed(result.current)).toEqual(['usual: gift']);
  });
});
