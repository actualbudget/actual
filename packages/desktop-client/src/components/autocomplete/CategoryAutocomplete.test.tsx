import {
  generateCategory,
  generateCategoryGroup,
} from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import type { CategoryGroupEntity } from '@actual-app/core/types/models';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { SpreadsheetProvider } from '#hooks/useSpreadsheet';
import { TestProviders } from '#mocks';

import { CategoryAutocomplete } from './CategoryAutocomplete';

// CategoryItem reads each category's balance from the spreadsheet.
vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

// Not good, see `Autocomplete.js` for details
function waitForAutocomplete() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

function makeGroup(name: string, categoryNames: string[]): CategoryGroupEntity {
  const group = generateCategoryGroup(name);
  return {
    ...group,
    categories: categoryNames.map(categoryName =>
      generateCategory(categoryName, group.id),
    ),
  };
}

describe('CategoryAutocomplete with a category set and nothing typed', () => {
  const categoryGroups = [
    makeGroup('Usual Expenses', ['Food', 'General', 'Bills']),
    makeGroup('Savings', ['Emergency']),
  ];
  const [food, general, bills] = categoryGroups[0].categories ?? [];
  const [emergency] = categoryGroups[1].categories ?? [];

  beforeEach(() => {
    initServer({
      query: async () => ({ data: [], dependencies: [] }),
      'get-cell': async () => ({ name: 'test-cell', value: 0 }),
    });
  });

  async function arrowDownThenKey(
    arrowDowns: number,
    key: '{Tab}' | '{Enter}',
  ) {
    const onUpdate = vi.fn();
    const onSelect = vi.fn();

    const { container } = render(
      <TestProviders>
        <SpreadsheetProvider>
          <CategoryAutocomplete
            value={food.id}
            embedded={false}
            categoryGroups={categoryGroups}
            showSplitOption
            showBalances={false}
            onUpdate={onUpdate}
            onSelect={onSelect}
          />
        </SpreadsheetProvider>
      </TestProviders>,
    );

    const input = container.querySelector('input');
    if (input == null) {
      throw new Error('no input');
    }
    await userEvent.click(input);
    for (let i = 0; i < arrowDowns; i++) {
      await userEvent.keyboard('{ArrowDown}');
    }
    const highlighted = document
      .querySelector('[data-highlighted]')
      ?.getAttribute('data-testid');
    await userEvent.keyboard(key);
    await waitForAutocomplete();

    // A table saves the value last reported through onUpdate on Tab, and the
    // one passed to onSelect on Enter.
    const calls = key === '{Tab}' ? onUpdate.mock.calls : onSelect.mock.calls;
    return { highlighted, committed: calls.at(-1)?.[0] };
  }

  // The split row is drawn first, in front of the categories.
  const cases: [number, string, string][] = [
    [3, 'General-category-item', general.id],
    [4, 'Bills-category-item', bills.id],
    [5, 'Emergency-category-item', emergency.id],
  ];

  test.each(cases)(
    'ArrowDown %i time(s), Tab takes the highlighted row',
    async (arrowDowns, row, id) => {
      const { highlighted, committed } = await arrowDownThenKey(
        arrowDowns,
        '{Tab}',
      );
      expect(highlighted).toBe(row);
      expect(committed).toBe(id);
    },
  );

  test.each(cases)(
    'ArrowDown %i time(s), Enter takes the highlighted row',
    async (arrowDowns, row, id) => {
      const { highlighted, committed } = await arrowDownThenKey(
        arrowDowns,
        '{Enter}',
      );
      expect(highlighted).toBe(row);
      expect(committed).toBe(id);
    },
  );
});
