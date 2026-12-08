import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createTestAppStore, TestProviders } from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { PercentInput } from './PercentInput';

function setup(numberFormat: string, value = 0, max?: number) {
  const onUpdatePercent = vi.fn();
  const store = createTestAppStore();
  store.dispatch(mergeSyncedPrefs({ numberFormat }));
  render(
    <TestProviders store={store}>
      <PercentInput value={value} max={max} onUpdatePercent={onUpdatePercent} />
    </TestProviders>,
  );
  return { input: screen.getByRole('textbox'), onUpdatePercent };
}

describe('PercentInput', () => {
  it('keeps a comma decimal separator in dot-comma format', () => {
    const { input, onUpdatePercent } = setup('dot-comma');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '12,5' } });
    fireEvent.blur(input);

    expect(onUpdatePercent).toHaveBeenCalledWith(12.5);
  });

  it('keeps a comma decimal separator in space-comma format', () => {
    const { input, onUpdatePercent } = setup('space-comma');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '12,5' } });
    fireEvent.blur(input);

    expect(onUpdatePercent).toHaveBeenCalledWith(12.5);
  });

  it('edits an existing fractional value in space-comma format', () => {
    const { input, onUpdatePercent } = setup('space-comma', 12.5);

    fireEvent.focus(input);
    expect(input).toHaveValue('12,5');
    fireEvent.change(input, { target: { value: '12,56' } });
    fireEvent.blur(input);

    expect(onUpdatePercent).toHaveBeenCalledWith(12.56);
  });

  it('accepts a pasted dot decimal in space-comma format', () => {
    const { input, onUpdatePercent } = setup('space-comma');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '12.5%' } });
    expect(input).toHaveValue('12,5');
    fireEvent.blur(input);

    expect(onUpdatePercent).toHaveBeenCalledWith(12.5);
  });

  it('treats a pasted dot thousands grouping as grouping in dot-comma format', () => {
    const { input, onUpdatePercent } = setup('dot-comma', 0, 1000);

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '1.000' } });
    expect(input).toHaveValue('1000');
    fireEvent.blur(input);

    expect(onUpdatePercent).toHaveBeenCalledWith(1000);
  });

  it('accepts a pasted dot decimal in dot-comma format', () => {
    const { input, onUpdatePercent } = setup('dot-comma');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '12.5%' } });
    expect(input).toHaveValue('12,5');
    fireEvent.blur(input);

    expect(onUpdatePercent).toHaveBeenCalledWith(12.5);
  });

  it('still accepts a dot decimal separator in comma-dot format', () => {
    const { input, onUpdatePercent } = setup('comma-dot');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '12.5' } });
    fireEvent.blur(input);

    expect(onUpdatePercent).toHaveBeenCalledWith(12.5);
  });
});
