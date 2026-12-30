import {
  initServer,
  serverPush,
} from '@actual-app/core/platform/client/connection';
import type { CategoryGroupEntity } from '@actual-app/core/types/models';
import { act, render, screen, waitFor } from '@testing-library/react';

import { SpreadsheetProvider } from '#hooks/useSpreadsheet';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { CoverModal } from './CoverModal';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => ({ isNarrowWidth: true }),
}));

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

function renderModal() {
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
        <CoverModal
          title="Clothing"
          month="2024-01"
          categoryId="clothing"
          amount={-6000}
          onSubmit={vi.fn()}
        />
      </SpreadsheetProvider>
    </TestProviders>,
  );
  return store;
}

describe('CoverModal', () => {
  it('clears the chosen category when it runs out of money', async () => {
    const store = renderModal();

    // The list of categories opens by itself
    const picker = await waitFor(() => {
      const modal = store.getState().modals.modalStack.at(-1);
      if (modal?.name !== 'category-autocomplete') {
        throw new Error('The list of categories did not open.');
      }
      return modal;
    });
    const transfer = screen.getByRole('button', { name: 'Transfer' });
    act(() => picker.options.onSelect('water', 'water'));
    expect(screen.getByRole('button', { name: 'water' })).toBeInTheDocument();
    expect(transfer).toBeEnabled();

    await setBalance('water', 0);

    expect(
      screen.queryByRole('button', { name: 'water' }),
    ).not.toBeInTheDocument();
    expect(transfer).toBeDisabled();
  });
});
