import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useFormat } from '#hooks/useFormat';
import { envelopeBudget } from '#spreadsheet/bindings';

import { SheetCell } from './table';

vi.mock('#hooks/useSheetValue', () => ({ useSheetValue: () => 4200 }));
vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: () => [undefined, vi.fn()],
}));

function BudgetCell({ onSave }: { onSave: (amount: number | null) => void }) {
  const format = useFormat();
  return (
    <SheetCell<'envelope-budget', 'budget'>
      name="budget"
      exposed
      focused
      valueProps={{
        binding: envelopeBudget.catBudgeted('groceries'),
        type: 'financial',
        formatExpr: format.forEdit,
        unformatExpr: format.fromEdit,
      }}
      onSave={onSave}
    />
  );
}

describe('SheetCell', () => {
  it.each([
    { typed: '(10+5', saved: 4200 },
    { typed: '3x15', saved: 4200 },
    { typed: '10+5', saved: 1500 },
    { typed: '', saved: null },
  ])('saves $saved when "$typed" is typed', ({ typed, saved }) => {
    const onSave = vi.fn();
    render(<BudgetCell onSave={onSave} />);
    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: typed } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSave).toHaveBeenLastCalledWith(saved);
  });
});
