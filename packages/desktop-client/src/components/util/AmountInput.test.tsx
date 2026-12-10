import { setStoredDecimalPlaces } from '@actual-app/core/shared/util';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AmountInput } from './AmountInput';

let mockPrefs: Record<string, string> = {};

vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: (name: string) => [mockPrefs[name], vi.fn()],
}));

afterEach(() => {
  setStoredDecimalPlaces(2);
});

describe('AmountInput', () => {
  it('keeps a hidden fraction until the text is edited', () => {
    mockPrefs = { defaultCurrencyCode: 'JPY', hideFraction: 'true' };
    const onUpdate = vi.fn();
    render(<AmountInput value={150050} onUpdate={onUpdate} />);
    const input = screen.getByRole('textbox');

    fireEvent.focus(input);
    fireEvent.keyUp(input, { key: 'Enter' });
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'Make negative' }));
    // Clearing and retyping the rounded text is an edit
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(input, { target: { value: '1,501' } });
    fireEvent.blur(input);

    expect(onUpdate.mock.calls).toEqual([
      [150050],
      [150050],
      [-150050],
      [-150100],
    ]);
  });

  it('enters typed digits at the precision amounts are edited with', () => {
    mockPrefs = { defaultCurrencyCode: '', amountDecimalPlaces: '3' };
    const onUpdate = vi.fn();
    render(
      <AmountInput value={0} zeroSign="+" autoDecimals onUpdate={onUpdate} />,
    );
    const input = screen.getByRole('textbox');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '1' } });
    expect(input).toHaveValue('0.001');
    fireEvent.change(input, { target: { value: '0.0012' } });
    expect(input).toHaveValue('0.012');
    fireEvent.blur(input);

    expect(onUpdate).toHaveBeenLastCalledWith(12);
  });
});
