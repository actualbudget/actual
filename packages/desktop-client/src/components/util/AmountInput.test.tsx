import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AmountInput } from './AmountInput';

vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: (name: string) => [
    { defaultCurrencyCode: 'JPY', hideFraction: 'true' }[name],
    vi.fn(),
  ],
}));

describe('AmountInput', () => {
  it('keeps a hidden fraction until the text is edited', () => {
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

  it.each([
    ['50+25', -7500],
    ['=50+25', -7500],
    ['10-15', 500],
    ['-50', -5000],
    ['=-50', -5000],
    ['\u221250', -5000],
    ['-(10+5)', -1500],
    ['+50', 5000],
  ])('reads %s in a negative field as %d', (typed, expected) => {
    const onUpdate = vi.fn();
    render(<AmountInput value={0} onUpdate={onUpdate} />);
    const input = screen.getByRole('textbox');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: typed } });
    fireEvent.blur(input);

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expected);
  });
});
