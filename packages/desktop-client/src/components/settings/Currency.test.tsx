import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CurrencySettings } from './Currency';

const setters = new Map<string, ReturnType<typeof vi.fn>>();
let mockPrefs: Record<string, string | undefined> = {};

vi.mock('#hooks/useSyncedPref', () => ({
  useSyncedPref: (name: string) => {
    if (!setters.has(name)) {
      setters.set(name, vi.fn());
    }
    return [mockPrefs[name], setters.get(name)];
  },
}));

vi.mock('@actual-app/components/select', () => ({
  Select: ({
    value,
    onChange,
    options,
  }: {
    value: string;
    onChange: (value: string) => void;
    options: [string, string][];
  }) => (
    <select value={value} onChange={e => onChange(e.target.value)}>
      {options.map(([code, label]) => (
        <option key={code} value={code}>
          {label}
        </option>
      ))}
    </select>
  ),
}));

describe('CurrencySettings', () => {
  beforeEach(() => {
    setters.clear();
    mockPrefs = { defaultCurrencyCode: 'JPY', amountDecimalPlaces: '0' };
  });

  it('keeps the stored decimal places when None is selected', async () => {
    render(<CurrencySettings />);

    await userEvent.selectOptions(screen.getAllByRole('combobox')[0], '');

    expect(setters.get('defaultCurrencyCode')).toHaveBeenCalledWith('');
    expect(setters.get('amountDecimalPlaces')).not.toHaveBeenCalled();
  });

  it('stores amounts at the decimal places of a picked currency', async () => {
    render(<CurrencySettings />);

    await userEvent.selectOptions(screen.getAllByRole('combobox')[0], 'EUR');

    expect(setters.get('amountDecimalPlaces')).toHaveBeenCalledWith('2');
  });
});
