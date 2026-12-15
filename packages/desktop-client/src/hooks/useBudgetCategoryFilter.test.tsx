import { act } from 'react';
import type { ReactNode } from 'react';

import { initServer } from '@actual-app/core/platform/client/connection';
import type { CategoryGroupEntity } from '@actual-app/core/types/models';
import { renderHook, waitFor } from '@testing-library/react';
import type { Mock } from 'vitest';

import { TestProviders } from '#mocks';
import { envelopeBudget } from '#spreadsheet/bindings';

import { useBudgetCategoryFilter } from './useBudgetCategoryFilter';
import { SpreadsheetProvider } from './useSpreadsheet';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

const cells = new Map<string, number>([
  [envelopeBudget.catBalance('food'), 12000],
  [envelopeBudget.catBalance('rent'), 0],
  [envelopeBudget.catBalance('fun'), -2500],
]);

const categoryGroups = [
  {
    id: 'expenses',
    name: 'Expenses',
    categories: [
      { id: 'food', name: 'Food', group: 'expenses' },
      { id: 'rent', name: 'Rent', group: 'expenses' },
      { id: 'fun', name: 'Fun', group: 'expenses' },
    ],
  },
] satisfies CategoryGroupEntity[];

function wrapper({ children }: { children: ReactNode }) {
  return (
    <TestProviders>
      <SpreadsheetProvider>{children}</SpreadsheetProvider>
    </TestProviders>
  );
}

function renderFilter() {
  return renderHook(
    () =>
      useBudgetCategoryFilter({
        type: 'envelope',
        month: '2026-12',
        categoryGroups,
        showHiddenCategories: false,
      }),
    { wrapper },
  );
}

describe('useBudgetCategoryFilter', () => {
  let getCell: Mock<
    (args: {
      sheetName: string;
      name: string;
    }) => Promise<{ name: string; value: number | string }>
  >;

  beforeEach(() => {
    localStorage.clear();
    getCell = vi.fn(async ({ name }: { sheetName: string; name: string }) => ({
      name,
      // An empty cell holds no number, like a category without a goal
      value: cells.get(name) ?? '',
    }));
    initServer({ 'get-cell': getCell });
  });

  it('reads nothing while unfiltered and the menu is closed', async () => {
    const { result } = renderFilter();

    expect(result.current.filter).toBe('all');
    expect(result.current.counts).toBeNull();
    // Let any pending reads start before checking
    await act(() => Promise.resolve());
    expect(getCell).not.toHaveBeenCalled();
  });

  it('counts the matches of every offered filter once the menu opens', async () => {
    const { result } = renderFilter();

    act(() => result.current.setIsMenuOpen(true));

    await waitFor(() =>
      expect(result.current.counts).toEqual({
        all: 3,
        available: 1,
        overspent: 1,
      }),
    );
    // Opening the menu does not filter the budget
    expect(result.current.filteredCategoryIds).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });
});
