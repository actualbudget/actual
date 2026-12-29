import { expect, it } from 'vitest';

import { formatValue, plotLabel, sharedUnit } from './formulaUnits';

it('adds a unit without rescaling or changing the report precision', () => {
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  expect(formatValue(number, 25, '%')).toBe('25%');
  expect(formatValue(number, -1 / 3, '%')).toBe('-0.33%');
  expect(formatValue(number, 4, 'days')).toBe('4 days');
  expect(formatValue(number, 12.5)).toBe('12.5');
});
it('only labels a shared scale when every plotted unit agrees', () => {
  expect(sharedUnit([{ unit: '%' }, { unit: '%' }])).toBe('%');
  expect(sharedUnit([{ unit: '%' }, {}])).toBeUndefined();
  expect(sharedUnit([{ unit: '%' }, { unit: 'USD' }])).toBeUndefined();
});
it('recognizes the earlier percentage label without duplicating the unit', () => {
  expect(plotLabel('Spending change (%)')).toEqual({
    label: 'Spending change',
    unit: '%',
  });
});
