import { useState } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FinancialInput } from './FinancialInput';

vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: () => [undefined, vi.fn()],
}));

function type(input: HTMLElement, text: string) {
  for (let end = 1; end <= text.length; end++) {
    fireEvent.change(input, { target: { value: text.slice(0, end) } });
  }
}

describe('FinancialInput', () => {
  it('keeps the amount when a sum is unreadable', () => {
    const onUpdate = vi.fn();
    render(<FinancialInput value={4200} onUpdate={onUpdate} />);
    const input = screen.getByRole('textbox');

    fireEvent.focus(input);
    type(input, '(10+5');
    fireEvent.blur(input);

    expect(onUpdate).not.toHaveBeenCalled();
    expect(input).toHaveValue('42.00');
  });

  it('reports zero for an unreadable sum, not a half-typed amount', () => {
    const onChangeValue = vi.fn();
    function Form() {
      const [value, setValue] = useState(4200);
      return (
        <FinancialInput
          value={value}
          onChangeValue={newValue => {
            onChangeValue(newValue);
            setValue(newValue);
          }}
        />
      );
    }
    render(<Form />);
    const input = screen.getByRole('textbox');

    fireEvent.focus(input);
    type(input, '(10+5)');
    expect(onChangeValue).toHaveBeenLastCalledWith(1500);
    type(input, '(10+5');
    fireEvent.blur(input);

    expect(onChangeValue).toHaveBeenLastCalledWith(0);
    expect(input).toHaveValue('0.00');
  });

  it('keeps the amount last saved with Enter or passed in', () => {
    const onUpdate = vi.fn();
    const { rerender } = render(
      <FinancialInput value={4200} onUpdate={onUpdate} />,
    );
    const input = screen.getByRole('textbox');

    fireEvent.focus(input);
    type(input, '50');
    fireEvent.keyUp(input, { key: 'Enter' });
    rerender(<FinancialInput value={5000} onUpdate={onUpdate} />);
    type(input, '(10+5');
    fireEvent.blur(input);
    rerender(<FinancialInput value={7000} onUpdate={onUpdate} />);
    fireEvent.focus(input);
    type(input, '(10+5');
    fireEvent.blur(input);

    expect(onUpdate.mock.calls).toEqual([[5000]]);
    expect(input).toHaveValue('70.00');
  });
});
