import { describe, expect, it } from 'vitest';

import {
  canFitCompactCategoryLabels,
  countGraphemes,
  getCompactLabelCapacity,
  hasRoomForCompactXAxis,
  truncateToCapacity,
} from './compactXAxis';

describe('compactXAxis', () => {
  it('hides the axis on short cards', () => {
    expect(hasRoomForCompactXAxis(80)).toBe(false);
    expect(hasRoomForCompactXAxis(200)).toBe(true);
  });

  it('only shows category labels when each keeps a few characters', () => {
    expect(canFitCompactCategoryLabels(getCompactLabelCapacity(300, 20))).toBe(
      false,
    );
    expect(canFitCompactCategoryLabels(getCompactLabelCapacity(600, 6))).toBe(
      true,
    );
    expect(getCompactLabelCapacity(600, 0)).toBe(0);
  });

  it('keeps labels that fit and shortens those that do not', () => {
    expect(truncateToCapacity('Food', 10)).toBe('Food');
    expect(truncateToCapacity('Entertainment', 6)).toBe('Enter…');
    expect(truncateToCapacity('Car insurance', 5)).toBe('Car…');
  });

  it('counts emoji as one character each', () => {
    expect('👨‍👩‍👧‍👦'.length).toBe(11);
    expect(countGraphemes('👨‍👩‍👧‍👦 Family')).toBe(8);
  });

  it('never cuts an emoji in half', () => {
    expect(truncateToCapacity('🇳🇱🇳🇱🇳🇱🇳🇱', 5)).toBe('🇳🇱🇳🇱…');
  });
});
