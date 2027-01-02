import { expect, it } from 'vitest';

import type { ReportDataset } from '#components/reports/reports/formula/calculations/formulaPreview';

import { formulaShares } from './formulaShares';

function row(key: string, value: number): ReportDataset['rows'][number] {
  return {
    group: { key, label: 'Food' },
    inputs: {},
    result: { value, error: null },
  };
}
it('keeps duplicate names in separate groups, ranks amounts and excludes zero', () => {
  const parents = new Map([
    ['a', { id: '1', name: 'Home' }],
    ['b', { id: '2', name: 'Travel' }],
  ]);
  expect(
    formulaShares([row('a', 2), row('b', 5), row('c', 0)], parents),
  ).toEqual({
    total: 7,
    items: [
      {
        name: 'Food',
        value: 5,
        groupIndex: 1,
        parent: parents.get('b'),
      },
      {
        name: 'Food',
        value: 2,
        groupIndex: 0,
        parent: parents.get('a'),
      },
    ],
  });
});
it('does not silently drop negatives or errors from the denominator', () => {
  expect(formulaShares([row('a', 5), row('b', -2)], new Map())).toBe(
    'negative',
  );
  expect(
    formulaShares(
      [
        row('a', 5),
        {
          ...row('b', 0),
          result: {
            value: null,
            error: { code: 'DIV', message: 'Division by zero' },
          },
        },
      ],
      new Map(),
    ),
  ).toBe('error');
});
it('handles empty and zero-only selections', () => {
  expect(formulaShares([], new Map())).toBe('empty');
  expect(formulaShares([row('a', 0)], new Map())).toBe('empty');
});

it('keeps sibling colors aligned with group totals regardless of spending rank', () => {
  const parents = new Map([
    ['a', { id: 'home', name: 'Home' }],
    ['b', { id: 'home', name: 'Home' }],
    ['c', { id: 'travel', name: 'Travel' }],
  ]);
  const categories = formulaShares(
    [row('a', 1), row('b', 4), row('c', 3)],
    parents,
  );
  const groups = formulaShares([row('home', 5), row('travel', 3)], new Map());
  expect(categories).toMatchObject({
    items: [{ groupIndex: 0 }, { groupIndex: 1 }, { groupIndex: 0 }],
  });
  expect(groups).toMatchObject({
    items: [{ groupIndex: 0 }, { groupIndex: 1 }],
  });
});

it('reserves palette slots only for groups with visible tiles', () => {
  const empty = Array.from({ length: 8 }, (_, i) => row(String(i), 0));
  const shares = formulaShares(
    [row('bills', 1), ...empty, row('usual', 2)],
    new Map(),
  );
  expect(shares).toMatchObject({
    items: [{ groupIndex: 1 }, { groupIndex: 0 }],
  });
});
