import { setStoredDecimalPlaces } from '@actual-app/core/shared/util';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useFormat } from './useFormat';

let mockPrefs: Record<string, string | undefined> = {};

vi.mock('./useSyncedPref', () => ({
  useSyncedPref: (name: string) => [mockPrefs[name], vi.fn()],
}));

afterEach(() => {
  mockPrefs = {};
  setStoredDecimalPlaces(2);
});

describe('useFormat', () => {
  it('reads and shows legacy amounts x100 in a currency without decimals', () => {
    mockPrefs = { defaultCurrencyCode: 'JPY' };
    const format = renderHook(() => useFormat()).result.current;

    expect(format(150000, 'financial')).toBe('\u202A¥\u202C1,500');
    expect(format.forEdit(150000)).toBe('1,500');
    expect(format.fromEdit('1500')).toBe(150000);
    expect(format.fromEdit(format.forEdit(150050))).toBe(150050);
  });

  it('stores and displays native 0dp amounts without hidden fractions', () => {
    mockPrefs = { defaultCurrencyCode: 'JPY', amountDecimalPlaces: '0' };
    const format = renderHook(() => useFormat()).result.current;

    expect(format(1500, 'financial')).toBe('\u202A¥\u202C1,500');
    expect(format.forEdit(1500)).toBe('1,500');
    expect(format.fromEdit('1000/3')).toBe(333);
    expect(format.fromEdit('1500.5')).toBe(1500);
    expect(format.fromEdit('1/0')).toBeNull();
  });

  it('reads amounts pasted with a currency symbol that holds an operator', () => {
    mockPrefs = { defaultCurrencyCode: 'PEN' };
    const format = renderHook(() => useFormat()).result.current;

    expect(format.fromEdit('S/1,500.00')).toBe(150000);
    expect(format.fromEdit('1/0')).toBeNull();
  });

  it('stores and displays native 3dp amounts accurately', () => {
    mockPrefs = { defaultCurrencyCode: '', amountDecimalPlaces: '3' };
    const format = renderHook(() => useFormat()).result.current;

    expect(format(1234, 'financial')).toBe('1.234');
    expect(format.forEdit(1234)).toBe('1.234');
    expect(format.fromEdit('1.234')).toBe(1234);
    expect(format.fromEdit('1.0005')).toBe(1000);
  });

  it('shows amounts at the currency decimals the stored precision holds', () => {
    mockPrefs = { defaultCurrencyCode: '', amountDecimalPlaces: '3' };
    expect(
      renderHook(() => useFormat()).result.current.displayDecimalPlaces,
    ).toBe(3);
    mockPrefs = { defaultCurrencyCode: 'JPY' };
    expect(
      renderHook(() => useFormat()).result.current.displayDecimalPlaces,
    ).toBe(0);
    mockPrefs = { defaultCurrencyCode: 'USD', amountDecimalPlaces: '0' };
    expect(
      renderHook(() => useFormat()).result.current.displayDecimalPlaces,
    ).toBe(0);
  });
});
