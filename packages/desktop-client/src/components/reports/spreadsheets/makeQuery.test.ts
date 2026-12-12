import { describe, expect, it } from 'vitest';

import { makeQuery } from './makeQuery';

function serialize(groupBy?: string) {
  return makeQuery(
    'assets',
    '2026-01-01',
    '2026-01-31',
    'Daily',
    '$and',
    [],
    groupBy,
  ).serialize();
}

describe('makeQuery', () => {
  it('groups and selects notes for tag reports', () => {
    const query = serialize('Tag');

    expect(query.groupExpressions).toContain('notes');
    expect(query.selectExpressions).toContain('notes');
  });

  it.each(['Category', 'Payee', 'Account', 'Interval', undefined])(
    'does not select notes for %s reports',
    groupBy => {
      const query = serialize(groupBy);

      expect(query.groupExpressions).not.toContain('notes');
      expect(query.selectExpressions).not.toContain('notes');
    },
  );

  it('queries Quarterly reports by month so they can be rolled up', () => {
    const query = makeQuery(
      'assets',
      '2026-01-01',
      '2026-06-30',
      'Quarterly',
      '$and',
      [],
    ).serialize();

    expect(query.groupExpressions).toContainEqual({ $month: '$date' });
    expect(query.selectExpressions).toContainEqual({
      date: { $month: '$date' },
    });
  });

  it('bounds by exact days when asked, for mid-month rolling windows', () => {
    const exact = makeQuery(
      'assets',
      '2016-04-06',
      '2017-04-05',
      'Monthly',
      '$and',
      [],
      undefined,
      true,
    ).serialize();
    const byMonth = makeQuery(
      'assets',
      '2016-04-06',
      '2017-04-05',
      'Monthly',
      '$and',
      [],
    ).serialize();

    expect(JSON.stringify(exact.filterExpressions)).toContain(
      JSON.stringify({ date: { $gte: '2016-04-06' } }),
    );
    expect(JSON.stringify(exact.filterExpressions)).toContain(
      JSON.stringify({ date: { $lte: '2017-04-05' } }),
    );
    expect(JSON.stringify(byMonth.filterExpressions)).not.toContain(
      JSON.stringify({ date: { $gte: '2016-04-06' } }),
    );
    // Aggregation stays at the report interval
    expect(exact.groupExpressions).toContainEqual({ $month: '$date' });
  });
});
