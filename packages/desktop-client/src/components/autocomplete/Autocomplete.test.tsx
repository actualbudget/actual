import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { Autocomplete } from '#components/autocomplete/Autocomplete';
import { TestProviders } from '#mocks';

const suggestions = [
  { id: 'cell', name: 'Cell' },
  { id: 'medical', name: 'Medical' },
  { id: 'internet', name: 'Internet' },
];

async function renderAndSearch() {
  render(
    <TestProviders>
      <Autocomplete
        strict
        highlightFirst
        value={null}
        suggestions={suggestions}
        onSelect={vi.fn()}
      />
      <div data-testid="outside" />
    </TestProviders>,
  );
  await userEvent.type(screen.getByRole('textbox'), 'e');
  await waitFor(() => expect(getItem('Cell')).toHaveAttribute(...HIGHLIGHTED));
}

const HIGHLIGHTED = ['aria-selected', 'true'] as const;

function getItem(name: string) {
  return screen.getByRole('button', { name });
}

function tap(element: Element) {
  fireEvent.touchStart(element);
  fireEvent.touchEnd(element);
}

describe('Autocomplete on a touch screen', () => {
  // The menu is drawn in a portal. When Downshift does not know about it, it
  // resets on `touchend` and scrolls the list before the click arrives, so the
  // tap selects another item (#6401)
  it('does not reset when an item in the menu is touched', async () => {
    await renderAndSearch();

    tap(getItem('Internet'));

    expect(getItem('Cell')).toHaveAttribute(...HIGHLIGHTED);
  });

  it('still resets when something outside the menu is touched', async () => {
    await renderAndSearch();

    tap(screen.getByTestId('outside'));

    await waitFor(() =>
      expect(getItem('Cell')).not.toHaveAttribute(...HIGHLIGHTED),
    );
  });
});
