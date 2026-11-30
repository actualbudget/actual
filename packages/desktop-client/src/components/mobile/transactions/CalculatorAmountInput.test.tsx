import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { createTestAppStore, TestProviders } from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { CalculatorAmountInput } from './CalculatorAmountInput';

function setup(prefs: Parameters<typeof mergeSyncedPrefs>[0] = {}) {
  const store = createTestAppStore();
  store.dispatch(mergeSyncedPrefs(prefs));
  render(
    <TestProviders store={store}>
      <CalculatorAmountInput value={0} autoFocus />
    </TestProviders>,
  );
  const input = screen.getByTestId<HTMLInputElement>('amount-input');
  const press = (keys: string) => {
    for (const key of keys) {
      const name = key === '<' ? '⌫' : key === '*' ? '×' : key;
      fireEvent.click(screen.getByText(name));
    }
  };
  return { input, press };
}

describe('CalculatorAmountInput', () => {
  it('enters amounts cents-first but leaves a multiplier as typed', () => {
    const { input, press } = setup();
    press('123+2.5*2');
    expect(input).toHaveValue('1.23+0.25*2');
    press('=');
    expect(input).toHaveValue('1.73');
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
});
