import { expect, it } from 'vitest';

import type { ReportDataset } from '#components/reports/reports/formula/calculations/formulaPreview';

import { assignAxis, hasValidAxes, scatterPoints } from './formulaScatter';

function dataset(...entries: [string, number | null][]): ReportDataset {
  return {
    columns: [],
    rows: entries.map(([key, value]) => ({
      group: { key, label: key },
      inputs: {},
      result:
        value === null
          ? { value: null, error: { code: 'DIV', message: 'Division by zero' } }
          : { value, error: null },
    })),
  };
}

it('matches by group even when X repeats and Y rows are reordered', () => {
  expect(
    scatterPoints(
      dataset(['Jan', 5], ['Feb', 5], ['Mar', 5]),
      dataset(['Mar', 0], ['Feb', 0], ['Jan', 1]),
    ),
  ).toEqual([
    { label: 'Jan', x: 5, y: 1 },
    { label: 'Feb', x: 5, y: 0 },
    { label: 'Mar', x: 5, y: 0 },
  ]);
});
it('omits missing and failed pairs while keeping signed and zero values', () => {
  expect(
    scatterPoints(
      dataset(['a', null], ['b', 1], ['c', 2], ['d', 0]),
      dataset(['a', 2], ['b', null], ['d', -1]),
    ),
  ).toEqual([{ label: 'd', x: 0, y: -1 }]);
});

it('preserves the opposite mapping unless the selected series needs to swap axes', () => {
  expect(assignAxis({ x: 3, y: 7 }, 'x', 8)).toEqual({ x: 8, y: 7 });
  expect(assignAxis({ x: 3, y: 7 }, 'y', 3)).toEqual({ x: 7, y: 3 });
  expect(assignAxis({ x: 0 }, 'y', 0)).toEqual({ x: undefined, y: 0 });
});

it('requires distinct scatter calculations that still exist after a rename', () => {
  const series = [{ id: 'RENAMED' }, { id: 'PREVIOUS' }];
  expect(hasValidAxes({ x: 'CURRENT', y: 'PREVIOUS' }, series)).toBe(false);
  expect(hasValidAxes({ x: 'PREVIOUS', y: 'PREVIOUS' }, series)).toBe(false);
  expect(hasValidAxes({ x: 'RENAMED', y: 'PREVIOUS' }, series)).toBe(true);
});
