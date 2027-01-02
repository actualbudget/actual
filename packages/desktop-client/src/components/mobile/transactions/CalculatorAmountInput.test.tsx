import { setNumberFormat } from '@actual-app/core/shared/util';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestAppStore, TestProviders } from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { CalculatorAmountInput } from './CalculatorAmountInput';
import type { CalculatorAmountInputProps } from './CalculatorAmountInput';

function setup(
  prefs: Parameters<typeof mergeSyncedPrefs>[0] = {},
  props: Partial<CalculatorAmountInputProps> = {},
) {
  const store = createTestAppStore();
  store.dispatch(mergeSyncedPrefs(prefs));
  render(
    <TestProviders store={store}>
      <CalculatorAmountInput value={0} autoFocus {...props} />
    </TestProviders>,
  );
  const input = screen.getByTestId<HTMLInputElement>('amount-input');
  const press = (keys: string) => {
    for (const key of keys) {
      const name = key === '<' ? '⌫' : key === '*' ? '×' : key;
      fireEvent.click(screen.getByRole('button', { name }));
    }
  };
  return { input, press };
}

describe('CalculatorAmountInput', () => {
  it('enters amounts cents-first but leaves a multiplier as typed', () => {
    const { input, press } = setup();
    press('123+25*2');
    expect(input).toHaveValue('1.23+0.25*2');
    press('=');
    expect(input).toHaveValue('1.73');
  });

  it('takes the digits before the decimal key as whole units', () => {
    const { input, press } = setup();
    press('12.');
    expect(input).toHaveValue('12.00');
    press('5');
    expect(input).toHaveValue('12.50');
    press('+.5=');
    expect(input).toHaveValue('13.00');
  });

  it('fills in from the cents again once the edit has ended', () => {
    const { input, press } = setup();
    press('12.5');
    fireEvent.click(screen.getByText('Apply'));
    input.focus();
    input.setSelectionRange(5, 5);
    press('7');
    expect(input).toHaveValue('125.07');
  });

  it('stops at two decimals after the decimal key', () => {
    const { input, press } = setup();
    press('12.345.');
    expect(input).toHaveValue('12.34');
  });

  it('backspaces decimals to zero, then the whole units', () => {
    const { input, press } = setup();
    press('12.34<');
    expect(input).toHaveValue('12.30');
    press('<<');
    expect(input).toHaveValue('12.00');
    press('<');
    expect(input).toHaveValue('1.00');
  });

  it('puts an operator typed in front of the decimals after the amount', () => {
    const { input, press } = setup();
    press('12.<<');
    expect(input).toHaveValue('1.00');
    press('+5');
    expect(input).toHaveValue('1.00+0.05');
  });

  it('types over a decimal the caret is in front of', () => {
    const { input, press } = setup();
    press('12300');
    input.setSelectionRange(4, 4);
    press('5');
    expect(input).toHaveValue('123.50');
    input.setSelectionRange(1, 1);
    press('9');
    expect(input).toHaveValue('1,923.50');
  });

  it('keeps a typed minus from turning an expense into income', () => {
    const onEnter = vi.fn();
    const { input, press } = setup({}, { negate: true, onEnter });
    press('-123');
    expect(input).toHaveValue('1.23');
    expect(screen.getByTestId('amount-sign')).toHaveTextContent('-');
    fireEvent.click(screen.getByText('Apply'));
    expect(onEnter).toHaveBeenCalledWith(-1.23);
  });

  it('makes an expense income with a typed plus', () => {
    const onEnter = vi.fn();
    const { input, press } = setup({}, { negate: true, onEnter });
    press('123');
    input.setSelectionRange(0, 0);
    press('+');
    expect(input).toHaveValue('1.23');
    expect(screen.queryByTestId('amount-sign')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Apply'));
    expect(onEnter).toHaveBeenCalledWith(1.23);
  });

  it('shows the sign of an expense in front of the amount', () => {
    render(
      <TestProviders store={createTestAppStore()}>
        <CalculatorAmountInput value={-12.5} negate />
      </TestProviders>,
    );
    expect(screen.getByTestId('amount-input')).toHaveValue('12.50');
    expect(screen.getByTestId('amount-sign')).toHaveTextContent('-');
  });

  it('backspaces one digit at a time down to empty', () => {
    const { input, press } = setup();
    press('12<');
    expect(input).toHaveValue('0.01');
    press('<');
    expect(input).toHaveValue('');
  });

  it('pastes a replacement as an amount, not a sequence of digits', async () => {
    const user = userEvent.setup();
    const { input, press } = setup();
    press('123');
    input.select();
    await user.paste('12.5');
    expect(input).toHaveValue('12.50');
  });

  it.each([
    { value: -5, pasted: '-12.50', saved: -12.5 },
    { value: -5, pasted: '12.50', saved: -12.5 },
    { value: 5, pasted: '-12.50', saved: -12.5 },
    { value: 5, pasted: '12.50', saved: 12.5 },
    { value: -5, pasted: '20-7.50', saved: -12.5 },
  ])(
    'saves $saved when $pasted is pasted over $value',
    async ({ value, pasted, saved }) => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      const { input } = setup({}, { value, negate: true, onChange });
      input.select();
      await user.paste(pasted);
      fireEvent.click(screen.getByText('Apply'));
      expect(onChange).toHaveBeenCalledExactlyOnceWith(saved);
    },
  );

  it('moves the sign of a pasted amount in front of the input', async () => {
    const user = userEvent.setup();
    const { input } = setup({}, { value: 5, negate: true });
    input.select();
    await user.paste('-12.50');
    expect(input).toHaveValue('12.50');
    expect(screen.getByTestId('amount-sign')).toBeInTheDocument();
  });

  it('keeps a pasted minus in an amount without a separate sign', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { input } = setup({}, { value: 5, onChange });
    input.select();
    await user.paste('-12.50');
    expect(input).toHaveValue('-12.50');
    fireEvent.click(screen.getByText('Apply'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(-12.5);
  });

  it('replaces a selected operand with zero', () => {
    const { input, press } = setup();
    press('123+45');
    input.setSelectionRange(5, input.value.length);
    press('0=');
    expect(input).toHaveValue('1.23');
  });

  it('takes digits as typed when fractions are hidden', () => {
    const { input, press } = setup({ hideFraction: 'true' });
    press('123');
    expect(input).toHaveValue('123');
  });

  it('keeps a JPY result in whole units when entry continues after equals', () => {
    const { input, press } = setup({ defaultCurrencyCode: 'JPY' });
    press('123=4');
    expect(input).toHaveValue('1234');
  });

  it('saves the amount when focus leaves for another control mid-keypress', () => {
    const onChange = vi.fn();
    render(
      <TestProviders store={createTestAppStore()}>
        <CalculatorAmountInput value={0} autoFocus onChange={onChange} />
        <button>Create</button>
      </TestProviders>,
    );
    const input = screen.getByTestId('amount-input');
    fireEvent.pointerDown(screen.getByText('5'));
    fireEvent.click(screen.getByText('5'));
    fireEvent.blur(input, { relatedTarget: screen.getByText('Create') });
    expect(onChange).toHaveBeenCalledWith(0.05);
  });

  it('applies an unchanged zero, but does not on dismiss', () => {
    const onChange = vi.fn();
    const onEnter = vi.fn();
    render(
      <TestProviders store={createTestAppStore()}>
        <CalculatorAmountInput
          value={0}
          autoFocus
          onChange={onChange}
          onEnter={onEnter}
        />
      </TestProviders>,
    );
    fireEvent.click(screen.getByText('Dismiss'));
    expect(onEnter).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Apply'));
    expect(onChange).not.toHaveBeenCalled();
    expect(onEnter).toHaveBeenCalledWith(0);
  });

  it('throws away an edit that was not applied when asked to', () => {
    const onChange = vi.fn();
    render(
      <TestProviders store={createTestAppStore()}>
        <CalculatorAmountInput
          value={12.5}
          autoFocus
          discardOnBlur
          onChange={onChange}
        />
        <button>Close</button>
      </TestProviders>,
    );
    const input = screen.getByTestId('amount-input');
    fireEvent.click(screen.getByText('5'));
    expect(input).toHaveValue('125.05');
    fireEvent.blur(input, { relatedTarget: screen.getByText('Close') });
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue('12.50');

    input.focus();
    fireEvent.click(screen.getByText('5'));
    fireEvent.click(screen.getByText('Apply'));
    expect(onChange).toHaveBeenCalledWith(125.05);
  });

  describe('with a space-comma number format', () => {
    beforeEach(() => {
      setNumberFormat({ format: 'space-comma', hideFraction: false });
    });
    afterEach(() => {
      setNumberFormat({ format: 'comma-dot', hideFraction: false });
    });

    it('leaves out the spaces between thousands', () => {
      const store = createTestAppStore();
      store.dispatch(mergeSyncedPrefs({ numberFormat: 'space-comma' }));
      render(
        <TestProviders store={store}>
          <CalculatorAmountInput value={1234.56} autoFocus />
        </TestProviders>,
      );
      const input = screen.getByTestId('amount-input');
      expect(input).toHaveValue('1234,56');
      fireEvent.click(screen.getByText('7'));
      expect(input).toHaveValue('12345,67');
      fireEvent.click(screen.getByText('='));
      expect(input).toHaveValue('12345,67');
    });

    it('has a decimal key that matches the number format', () => {
      const { input, press } = setup({ numberFormat: 'space-comma' });
      expect(input).toHaveAttribute('placeholder', '0,00');
      expect(screen.queryByText('.')).not.toBeInTheDocument();
      press('100*2,5=');
      expect(input).toHaveValue('2,50');
    });
  });
});

function setupSigned(props: Partial<CalculatorAmountInputProps> = {}) {
  const onChange = vi.fn();
  render(
    <TestProviders store={createTestAppStore()}>
      <CalculatorAmountInput
        variant="signed"
        value={0}
        onChange={onChange}
        {...props}
      />
    </TestProviders>,
  );
  const input = screen.getByRole('textbox');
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

  it('keeps the sign of the amount being replaced', () => {
    const { input, onChange, type } = setupSigned({ value: -12.5 });
    type('20.00');
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(-20);
    expect(input).toHaveValue('20.00');
    expect(negativeSign()).toBeInTheDocument();
  });

  it('starts an empty amount as positive', () => {
    const { input, onChange, type } = setupSigned();
    expect(positiveSign()).toBeInTheDocument();
    type('5.00');
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(5);
  });

  it('keeps the payment sign after evaluating zero', () => {
    const { input, onChange, type } = setupSigned({ negate: true });
    // Negating a negative-zero result gives +0 even on a payment.
    type('0/-1');
    fireEvent.keyDown(input, { key: '=' });
    expect(input).toHaveValue('');
    expect(negativeSign()).toBeInTheDocument();
    type('5.00');
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(-5);
  });

  it('switches the sign from the button and saves it straight away', async () => {
    const { input, onChange } = setupSigned({ value: -12.5 });
    expect(input).toHaveValue('12.50');
    await userEvent.click(
      screen.getByRole('button', { name: 'Make positive' }),
    );
    expect(onChange).toHaveBeenCalledWith(12.5);
    expect(input).toHaveValue('12.50');
    expect(positiveSign()).toBeInTheDocument();
  });

  it('shows the sign of the result when an expression cancels the chosen one', () => {
    const { input, onChange, type } = setupSigned({ value: 5 });
    fireEvent.focus(input);
    fireEvent.click(screen.getByText('+ / -'));
    type('10.00-15.00');
    fireEvent.blur(input);
    expect(input).toHaveValue('5.00');
    expect(positiveSign()).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('switches to the opposite of a sign that an expression produced', () => {
    const { input, onChange, type } = setupSigned({ value: 12.5 });
    type('10.00-15.00');
    fireEvent.click(screen.getByText('+ / -'));
    expect(input).toHaveValue('5.00');
    expect(positiveSign()).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(5);
  });

  it('disables the sign button with the input', () => {
    setupSigned({ value: 12.5, disabled: true });
    expect(positiveSign()).toBeDisabled();
  });
});
