// Regression tests for:
//   #4381 - the filtered balance ignores a note that sits on a split parent
//   #5640 - a custom report tag filter ignores a tag on a split parent
//
// A split's money is counted on its children (the aggregate path forces
// `is_parent = 0`), so a note on the parent has to be visible from the
// children. These tests drive the same path the UI does: conditions ->
// `conditionsToAQL` -> aqlQuery.
import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { batchMessages, setSyncingMode } from '#server/sync';
import { conditionsToAQL } from '#server/transactions/transaction-rules';
import { q } from '#shared/query';

beforeEach(global.emptyDatabase());

async function insertAll(
  transactions: Parameters<typeof db.insertTransaction>[0][],
) {
  await db.insertAccount({ id: 'acc', name: 'test' });
  return batchMessages(async () => {
    for (const trans of transactions) {
      void db.insertTransaction(trans);
    }
  });
}

async function sumFor(
  conditions: Parameters<typeof conditionsToAQL>[0],
  splits: 'grouped' | 'inline' = 'grouped',
) {
  const { filters, errors } = conditionsToAQL(conditions);
  expect(errors).toEqual([]);

  const { data } = await aqlQuery(
    q('transactions')
      .filter({ $and: filters })
      .options({ splits })
      .calculate({ $sum: '$amount' })
      .serialize(),
  );
  return data;
}

describe('a split child matches its parent note', () => {
  beforeEach(async () => {
    setSyncingMode('import');
    await insertAll([
      // $50 normal transaction, tagged
      {
        id: 'n1',
        date: '2026-01-05',
        account: 'acc',
        amount: -5000,
        notes: '#test-tag',
      },
      // $1,000 split, tagged only on the parent
      {
        id: 'p1',
        date: '2026-01-05',
        account: 'acc',
        amount: -100000,
        notes: '#test-tag',
        is_parent: true,
      },
      {
        id: 'c1',
        date: '2026-01-05',
        account: 'acc',
        amount: -75000,
        parent_id: 'p1',
        is_child: true,
      },
      {
        id: 'c2',
        date: '2026-01-05',
        account: 'acc',
        amount: -25000,
        parent_id: 'p1',
        is_child: true,
      },
      // $140.73 split with plain text on the parent and one child of its own
      {
        id: 'p2',
        date: '2026-01-06',
        account: 'acc',
        amount: -14073,
        notes: 'kro',
        is_parent: true,
      },
      {
        id: 'c3',
        date: '2026-01-06',
        account: 'acc',
        amount: -4073,
        notes: 'mine',
        parent_id: 'p2',
        is_child: true,
      },
      {
        id: 'c4',
        date: '2026-01-06',
        account: 'acc',
        amount: -10000,
        parent_id: 'p2',
        is_child: true,
      },
    ]);
  });

  test('contains() sees a tag that is only on the parent', async () => {
    expect(
      await sumFor([{ field: 'notes', op: 'contains', value: '#test-tag' }]),
    ).toBe(-105000);
  });

  test('hasTags() sees a tag that is only on the parent', async () => {
    expect(
      await sumFor([{ field: 'notes', op: 'hasTags', value: '#test-tag' }]),
    ).toBe(-105000);
  });

  test('hasNoneOfTags() leaves out children whose parent has the tag', async () => {
    expect(
      await sumFor([
        { field: 'notes', op: 'hasNoneOfTags', value: '#test-tag' },
      ]),
    ).toBe(-14073);
  });

  test('the same holds for an inline query', async () => {
    expect(
      await sumFor(
        [{ field: 'notes', op: 'contains', value: '#test-tag' }],
        'inline',
      ),
    ).toBe(-105000);
  });

  test('plain text on the parent is visible from the children', async () => {
    expect(
      await sumFor([{ field: 'notes', op: 'contains', value: 'kro' }]),
    ).toBe(-14073);
  });

  test('a child is excluded when its own note matches a negative filter', async () => {
    expect(
      await sumFor([
        { field: 'notes', op: 'contains', value: 'kro' },
        { field: 'notes', op: 'doesNotContain', value: 'mine' },
      ]),
    ).toBe(-10000);
  });

  test('exact match sees the parent note too', async () => {
    expect(
      await sumFor([{ field: 'notes', op: 'is', value: '#test-tag' }]),
    ).toBe(-105000);
  });

  test('exact match still matches a child own note', async () => {
    expect(await sumFor([{ field: 'notes', op: 'is', value: 'mine' }])).toBe(
      -4073,
    );
  });
});

// The shape where the two candidate rules disagree (#5640): a child repeats
// the tag that is already on its parent. Inheritance counts the whole split;
// "any child matches, so only children count" would drop the untagged line.
describe('a child that repeats the parent tag', () => {
  beforeEach(async () => {
    setSyncingMode('import');
    await insertAll([
      {
        id: 'p3',
        date: '2026-02-01',
        account: 'acc',
        amount: -33333,
        notes: '#trip',
        is_parent: true,
      },
      {
        id: 'c5',
        date: '2026-02-01',
        account: 'acc',
        amount: -22222,
        notes: '#trip',
        parent_id: 'p3',
        is_child: true,
      },
      {
        id: 'c6',
        date: '2026-02-01',
        account: 'acc',
        amount: -11111,
        parent_id: 'p3',
        is_child: true,
      },
      // An unrelated transaction with the same tag, so the total is not just
      // the split.
      {
        id: 'n2',
        date: '2026-02-01',
        account: 'acc',
        amount: -5000,
        notes: '#trip',
      },
    ]);
  });

  test('the split still counts in full (333.33, not 222.22)', async () => {
    expect(
      await sumFor([{ field: 'notes', op: 'hasTags', value: '#trip' }]),
    ).toBe(-38333);
  });
});

// Sums leave out split parents, so they can't show whether a parent was
// wrongly matched. `splits: 'all'` returns every matching row, parents included.
test('hasNoneOfTags() does not match split parents', async () => {
  setSyncingMode('import');
  const row = { date: '2026-03-01', account: 'acc', amount: -1000 };
  const parent = { ...row, amount: -2000, is_parent: true };
  const child = { ...row, is_child: true };
  await insertAll([
    { ...row, id: 'single' },
    { ...parent, id: 'all-tagged' },
    { ...child, id: 'all-tagged-1', parent_id: 'all-tagged', notes: '#work' },
    { ...child, id: 'all-tagged-2', parent_id: 'all-tagged', notes: '#work' },
    { ...parent, id: 'mixed' },
    { ...child, id: 'mixed-1', parent_id: 'mixed', notes: '#work' },
    { ...child, id: 'mixed-2', parent_id: 'mixed' },
  ]);

  const { filters } = conditionsToAQL([
    { field: 'notes', op: 'hasNoneOfTags', value: '#work' },
  ]);
  const { data } = await aqlQuery(
    q('transactions')
      .filter({ $and: filters })
      .select('id')
      .options({ splits: 'all' }),
  );
  expect(data.map((t: { id: string }) => t.id).sort()).toEqual([
    'mixed-2',
    'single',
  ]);
});
