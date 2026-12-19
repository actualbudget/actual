import { describe, expect, it } from 'vitest';

import {
  forecastPurchasingPower,
  readForecastInflation,
} from './forecastPurchasingPower';

describe('forecast purchasing power', () => {
  const inflation = { anchorDate: '2024-02-29', inflationRate: 0.1 };

  it('converts balances on both sides of the anchor into the same money', () => {
    expect(forecastPurchasingPower(10000, '2023-02-28', inflation)).toBe(11000);
    expect(forecastPurchasingPower(11000, '2024-02-29', inflation)).toBe(11000);
    expect(forecastPurchasingPower(12100, '2025-02-28', inflation)).toBe(11000);
  });

  it('compounds on anniversaries and discounts fractional years', () => {
    expect(forecastPurchasingPower(12100, '2025-02-28', inflation)).toBe(11000);
    expect(forecastPurchasingPower(-12100, '2026-02-28', inflation)).toBe(
      -10000,
    );
    expect(forecastPurchasingPower(11000, '2024-08-29', inflation)).toBe(10489);
  });

  it('rejects invalid rates and impossible dates in saved settings', () => {
    expect(
      readForecastInflation({ ...inflation, anchorDate: '2025-02-29' }),
    ).toBeUndefined();
    expect(
      readForecastInflation({ ...inflation, inflationRate: 1.01 }),
    ).toBeUndefined();
    expect(readForecastInflation(inflation)).toEqual(inflation);
  });
});
