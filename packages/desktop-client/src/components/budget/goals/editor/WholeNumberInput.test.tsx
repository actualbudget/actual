import { useState } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { WholeNumberInput } from './WholeNumberInput';

function renderInput({ initial, min }: { initial: number; min: number }) {
  const onChangeNumber = vi.fn();

  function Wrapper() {
    const [value, setValue] = useState(initial);
    return (
      <WholeNumberInput
        aria-label="Weight"
        min={min}
        value={value}
        onChangeNumber={next => {
          onChangeNumber(next);
          setValue(next);
        }}
      />
    );
  }

  render(<Wrapper />);
  return { input: screen.getByLabelText('Weight'), onChangeNumber };
}

describe('WholeNumberInput', () => {
  it('can be emptied and given a new number', async () => {
    const { input, onChangeNumber } = renderInput({ initial: 1, min: 0 });

    await userEvent.type(input, '{Backspace}');
    expect(input).toHaveValue(null);
    expect(onChangeNumber).not.toHaveBeenCalled();

    await userEvent.type(input, '5');
    expect(input).toHaveValue(5);
    expect(onChangeNumber).toHaveBeenCalledExactlyOnceWith(5);
  });

  it('reports a number without waiting for the field to lose focus', () => {
    const { input, onChangeNumber } = renderInput({ initial: 1, min: 1 });

    fireEvent.change(input, { target: { value: '2' } });

    expect(onChangeNumber).toHaveBeenCalledExactlyOnceWith(2);
  });

  it.each(['', '0', '-3'])(
    'goes back to the last valid number after leaving "%s" in it',
    text => {
      const { input, onChangeNumber } = renderInput({ initial: 4, min: 1 });

      fireEvent.change(input, { target: { value: text } });
      fireEvent.blur(input);

      expect(input).toHaveValue(4);
      expect(onChangeNumber).not.toHaveBeenCalled();
    },
  );
});
