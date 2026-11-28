import { setNumberFormat } from '@actual-app/core/shared/util';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CalculatorAmountInput } from './CalculatorAmountInput';
import type { CalculatorAmountInputProps } from './CalculatorAmountInput';

function setup(props: Partial<CalculatorAmountInputProps> = {}) {
  const onChange = vi.fn();
  render(
    <CalculatorAmountInput
      variant="signed"
      value={0}
      onChange={onChange}
      {...props}
    />,
  );
  const input = screen.getByTestId<HTMLInputElement>('amount-input');
  const type = (text: string) => {
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: text } });
  };
  return { input, onChange, type };
}

// The sign button is labelled with what pressing it does
const negativeSign = () =>
  screen.queryByRole('button', { name: 'Make positive' });
const positiveSign = () =>
  screen.queryByRole('button', { name: 'Make negative' });

describe('CalculatorAmountInput signed variant', () => {
  beforeEach(() => {
    setNumberFormat({ format: 'comma-dot', hideFraction: false });
  });

  it('shows the sign on the button and the amount without it', () => {
    const { input } = setup({ value: -12.5 });
    expect(input).toHaveValue('12.50');
    expect(negativeSign()).toBeInTheDocument();
    expect(positiveSign()).not.toBeInTheDocument();
  });

  it('shows a positive amount with a plus button', () => {
    const { input } = setup({ value: 12.5 });
    expect(input).toHaveValue('12.50');
    expect(positiveSign()).toBeInTheDocument();
  });

  it('keeps the sign of the amount being replaced', () => {
    const { input, onChange, type } = setup({ value: -12.5 });
    type('20');
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(-20);
    expect(input).toHaveValue('20.00');
    expect(negativeSign()).toBeInTheDocument();
  });

  it('starts an empty amount as positive', () => {
    const { input, onChange, type } = setup();
    expect(positiveSign()).toBeInTheDocument();
    type('5');
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(5);
  });

  it('starts an empty amount as negative when negated', () => {
    const { input, onChange, type } = setup({ negate: true });
    expect(negativeSign()).toBeInTheDocument();
    type('5');
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(-5);
  });

  it('switches the sign from the button and saves it straight away', async () => {
    const { input, onChange } = setup({ value: -12.5 });
    await userEvent.click(
      screen.getByRole('button', { name: 'Make positive' }),
    );
    expect(onChange).toHaveBeenCalledWith(12.5);
    expect(input).toHaveValue('12.50');
    expect(positiveSign()).toBeInTheDocument();
  });

  it('shows the sign of the result when an expression cancels the chosen one', () => {
    const { input, onChange, type } = setup({ value: 5 });
    fireEvent.focus(input);
    fireEvent.click(screen.getByText('+ / -'));
    type('10-15');
    fireEvent.blur(input);
    expect(input).toHaveValue('5.00');
    expect(positiveSign()).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('switches to the opposite of a sign that an expression produced', () => {
    const { input, onChange, type } = setup({ value: 12.5 });
    type('10-15');
    fireEvent.click(screen.getByText('+ / -'));
    expect(input).toHaveValue('5.00');
    expect(positiveSign()).toBeInTheDocument();
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(5);
  });

  it('follows the sign key of the calculator', () => {
    const { input, onChange, type } = setup({ value: 12.5 });
    type('20');
    fireEvent.click(screen.getByText('+ / -'));
    expect(negativeSign()).toBeInTheDocument();
    expect(input).toHaveValue('20.00');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(-20);
  });

  it('disables the sign button with the input', () => {
    setup({ value: 12.5, disabled: true });
    expect(positiveSign()).toBeDisabled();
  });
});
