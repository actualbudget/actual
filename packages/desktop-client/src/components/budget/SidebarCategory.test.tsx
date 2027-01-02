import React from 'react';
import type { ReactNode } from 'react';

import { generateCategory } from '@actual-app/core/mocks';
import { initServer } from '@actual-app/core/platform/client/connection';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';

import { SidebarCategory } from './SidebarCategory';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

describe('SidebarCategory context menu', () => {
  let store: ReturnType<typeof configureTestAppStore>;

  const category = generateCategory('Groceries', 'group-id');

  beforeEach(() => {
    initServer({
      query: async () => ({ data: [], dependencies: [] }),
      'get-cell': async () => ({ name: 'test-cell', value: 0 }),
    });

    store = configureTestAppStore({ queryClient: createTestQueryClient() });
  });

  function renderRow(children: ReactNode) {
    return render(<TestProviders store={store}>{children}</TestProviders>);
  }

  function contextMenuItemNames() {
    return store
      .getState()
      .contextMenu.items.map(item =>
        typeof item === 'object' ? item.name : null,
      );
  }

  it('opens after the category has been renamed', async () => {
    const onSave = vi.fn();
    const onEditName = vi.fn();

    const { rerender } = renderRow(
      <SidebarCategory
        innerRef={null}
        category={category}
        editing={false}
        onEditName={onEditName}
        onSave={onSave}
        onDelete={vi.fn()}
      />,
    );

    await userEvent.pointer({
      keys: '[MouseRight]',
      target: screen.getByText('Groceries'),
    });

    expect(store.getState().contextMenu.isOpen).toBe(true);
    expect(contextMenuItemNames()).toEqual([
      'rename',
      'toggle-visibility',
      'delete',
    ]);

    store.dispatch({ type: 'contextMenu/closeContextMenu' });

    // Renaming exposes the cell's input, which unmounts the row's display
    // node, then puts a brand new one back when editing ends.
    rerender(
      <TestProviders store={store}>
        <SidebarCategory
          innerRef={null}
          category={category}
          editing
          onEditName={onEditName}
          onSave={onSave}
        />
      </TestProviders>,
    );

    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, 'Food');
    // jsdom reports the document as unfocused while a blur is dispatched
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    await userEvent.click(document.body);
    hasFocus.mockRestore();

    expect(onEditName).toHaveBeenCalledWith(null);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Food' }),
    );

    const renamed = { ...category, name: 'Food' };
    rerender(
      <TestProviders store={store}>
        <SidebarCategory
          innerRef={null}
          category={renamed}
          editing={false}
          onEditName={onEditName}
          onSave={onSave}
          onDelete={vi.fn()}
        />
      </TestProviders>,
    );

    await userEvent.pointer({
      keys: '[MouseRight]',
      target: screen.getByText('Food'),
    });

    expect(store.getState().contextMenu.isOpen).toBe(true);
    expect(contextMenuItemNames()).toEqual([
      'rename',
      'toggle-visibility',
      'delete',
    ]);
  });
});
