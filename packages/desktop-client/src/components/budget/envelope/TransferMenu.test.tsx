import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { TestProviders } from '#mocks';

import { HoldMenu } from './HoldMenu';
import { TransferMenu } from './TransferMenu';

vi.mock('#hooks/useCategories', () => ({
  useCategories: () => ({ data: { grouped: [], list: [] } }),
}));
vi.mock('#hooks/useSheetValue', async () => {
  const { useEffect, useRef } = await import('react');
  return {
    useSheetValue: (_: string, onChange?: (r: { value: number }) => void) => {
      const initialOnChange = useRef(onChange);
      useEffect(() => initialOnChange.current?.({ value: 540000 }), []);
      return 540000;
    },
  };
});
vi.mock('#components/autocomplete/CategoryAutocomplete', () => ({
  CategoryAutocomplete: ({ onSelect }: { onSelect: (id: string) => void }) => (
    <button type="button" onClick={() => onSelect('groceries')}>
      Pick groceries
    </button>
  ),
}));

const typed = [
  { text: '(10+5)', moved: 1500 },
  { text: '50', moved: 5000 },
  { text: '(10+5', moved: 0 },
  { text: '3x15', moved: 0 },
];

describe('TransferMenu', () => {
  it.each(typed)('moves $moved when "$text" is typed', async row => {
    const onSubmit = vi.fn();
    render(
      <TestProviders>
        <TransferMenu
          initialAmount={540000}
          onSubmit={onSubmit}
          onClose={vi.fn()}
        />
      </TestProviders>,
    );
    const input = screen.getByRole('textbox');

    await userEvent.click(screen.getByText('Pick groceries'));
    await userEvent.clear(input);
    await userEvent.type(input, row.text);
    await userEvent.click(screen.getByRole('button', { name: 'Transfer' }));

    expect(onSubmit.mock.calls).toEqual(
      row.moved ? [[row.moved, 'groceries']] : [],
    );
  });
});

describe('HoldMenu', () => {
  it.each(typed)('holds $moved when "$text" is typed', async row => {
    const onSubmit = vi.fn();
    render(
      <TestProviders>
        <HoldMenu onSubmit={onSubmit} onClose={vi.fn()} />
      </TestProviders>,
    );
    const input = screen.getByRole('textbox');

    await userEvent.clear(input);
    await userEvent.type(input, row.text);
    await userEvent.click(screen.getByRole('button', { name: 'Hold' }));

    expect(onSubmit.mock.calls).toEqual([[row.moved]]);
  });
});
