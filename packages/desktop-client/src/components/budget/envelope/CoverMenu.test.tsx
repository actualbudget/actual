import {
  initServer,
  serverPush,
} from '@actual-app/core/platform/client/connection';
import type { CategoryGroupEntity } from '@actual-app/core/types/models';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { SheetNameProvider } from '#hooks/useSheetName';
import { SpreadsheetProvider } from '#hooks/useSpreadsheet';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { CoverMenu } from './CoverMenu';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

const group: CategoryGroupEntity = {
  id: 'usual',
  name: 'Usual',
  categories: ['clothing', 'food', 'water'].map(id => ({
    id,
    name: id,
    group: 'usual',
  })),
};

async function setBalance(id: string, value: number) {
  await act(async () => {
    serverPush('cells-changed', [
      { name: `budget202401!leftover-${id}`, value },
    ]);
  });
}

async function renderMenuAndPickWater() {
  const onSubmit = vi.fn<(amount: number, categoryId: string) => void>();
  initServer({
    'get-categories': async () => ({
      grouped: [group],
      list: group.categories ?? [],
    }),
    'get-cell': async ({ sheetName, name }) => ({
      name: `${sheetName}!${name}`,
      value: name === 'leftover-food' || name === 'leftover-water' ? 9000 : 0,
    }),
  });
  const queryClient = createTestQueryClient();
  const store = configureTestAppStore({ queryClient });
  render(
    <TestProviders queryClient={queryClient} store={store}>
      <SpreadsheetProvider>
        <SheetNameProvider name="budget202401">
          <CoverMenu
            month="2024-01"
            categoryId="clothing"
            initialAmount={-6000}
            onSubmit={onSubmit}
            onClose={vi.fn()}
          />
        </SheetNameProvider>
      </SpreadsheetProvider>
    </TestProviders>,
  );
  await userEvent.click(await screen.findByTestId('water-category-item'));
  const from = await screen.findByPlaceholderText('(none)');
  expect(from).toHaveValue('water');
  return { onSubmit, from };
}

describe('CoverMenu', () => {
  it('keeps the chosen category when the list changes', async () => {
    const { onSubmit, from } = await renderMenuAndPickWater();

    await setBalance('food', 0);
    await userEvent.click(screen.getByDisplayValue('60.00'));

    expect(from).toHaveValue('water');
    await userEvent.click(screen.getByRole('button', { name: 'Transfer' }));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(6000, 'water');
  });

  it('clears the chosen category when it runs out of money', async () => {
    const { from } = await renderMenuAndPickWater();
    expect(screen.getByRole('button', { name: 'Transfer' })).toBeEnabled();

    await setBalance('water', 0);

    expect(from).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Transfer' })).toBeDisabled();
  });

  it('keeps what is being typed when a balance changes', async () => {
    const { from } = await renderMenuAndPickWater();
    await userEvent.clear(from);
    await userEvent.type(from, 'fo');

    await setBalance('food', 8000);

    expect(from).toHaveValue('fo');
  });

  it('keeps what is being typed when another category runs out of money', async () => {
    const { from } = await renderMenuAndPickWater();
    await userEvent.clear(from);
    await userEvent.type(from, 'fo');

    await setBalance('food', 0);

    expect(from).toHaveValue('fo');
  });
});
