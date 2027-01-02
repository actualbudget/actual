import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useFormat } from './useFormat';

vi.mock('./useSyncedPref', () => ({
  useSyncedPref: (name: string) => [
    name === 'defaultCurrencyCode' ? 'JPY' : undefined,
    vi.fn(),
  ],
}));

describe('useFormat', () => {
  it('reads and shows amounts ×100 in a currency without decimals', () => {
    const format = renderHook(() => useFormat()).result.current;

    expect(format(150000, 'financial')).toBe('‪¥‬1,500');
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

  it.each([
    '(10+5',
    '(10-5',
    '(10*5',
    '(10\u00D75',
    '(10\u00F75',
    '10+5+',
    '+50+20',
    '$-50\u221220',
    '1/0',
    '2^1024',
    '3x15',
    '3 X 15',
    '10+3x5',
    '3x$15',
  ])('does not turn the unreadable sum %s into an amount', typed => {
    const format = renderHook(() => useFormat()).result.current;

    expect(format.fromEdit(typed)).toBeNull();
    expect(format.fromEdit(typed, 4200)).toBe(4200);
    expect(format.fromEdit(typed, 0, 4200)).toBe(4200);
  });

  it.each([
    ['(1,234.56', 123456],
    ['50-', 5000],
    ['10+', 1000],
    ['50,-', 5000],
    ['$-50', -5000],
    ['+50', 5000],
    ['S/ 50', 5000],
    ['x50', 5000],
    ['50 XAF', 5000],
    ['MXN 50 + MXN 20', 7000],
    ['50 + XAF 20', 7000],
    ['50 + tax 20', 7000],
    ['x50 + 20', 7000],
    ['(50)', 5000],
  ])('still reads the single amount or sum in %s', (typed, expected) => {
    const format = renderHook(() => useFormat()).result.current;

    expect(format.fromEdit(typed, 0, 4200)).toBe(expected);
  });

  it.each(['', ' ', 'abc', '-'])('returns the default for %j', typed => {
    const format = renderHook(() => useFormat()).result.current;

    expect(format.fromEdit(typed, 0, 4200)).toBe(0);
  });
});
