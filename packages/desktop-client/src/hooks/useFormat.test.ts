import type { SyncedPrefs } from '@actual-app/core/types/prefs';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useFormat } from './useFormat';

let prefs: SyncedPrefs;

vi.mock('./useSyncedPref', () => ({
  useSyncedPref: (name: keyof SyncedPrefs) => [prefs[name], vi.fn()],
}));

describe('useFormat', () => {
  it.each([
    [undefined, '12.34kr'],
    ['invalid', '12.34kr'],
    ['before', '\u202Akr\u202C12.34'],
  ])('formats DKK with symbol position %s', (position, expected) => {
    prefs = { defaultCurrencyCode: 'DKK', currencySymbolPosition: position };
    const format = renderHook(() => useFormat()).result.current;
    expect(format(1234, 'financial')).toBe(expected);
  });

  it('reads and shows amounts ×100 in a currency without decimals', () => {
    prefs = { defaultCurrencyCode: 'JPY' };
    const format = renderHook(() => useFormat()).result.current;

    expect(format(150000, 'financial')).toBe('‪¥‬1,500');
    expect(format(-150000, 'financial')).toBe('-\u202A¥\u202C1,500');
    expect(format.forEdit(150000)).toBe('1,500');
    expect(format.fromEdit('1500')).toBe(150000);
    expect(format.fromEdit(format.forEdit(150050))).toBe(150050);
  });

  it('totals a sum instead of joining its digits', () => {
    const format = renderHook(() => useFormat()).result.current;

    expect(format.fromEdit('50+25')).toBe(7500);
    expect(format.fromEdit('=50+25')).toBe(7500);
    expect(format.fromEdit('-(10+5)')).toBe(-1500);
  });
});
