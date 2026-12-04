import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { buildAggregateAccount } from './build-aggregate-account';

const fixture = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'fixtures/xp-holdings.json'),
    'utf8',
  ),
) as {
  itemId: string;
  institutionName: string;
  investments: Array<{
    id: string;
    name: string;
    balance: number;
    status: string;
    currencyCode: string;
  }>;
};

describe('buildAggregateAccount', () => {
  it('builds a synthetic INVESTMENT aggregate account', () => {
    const account = buildAggregateAccount({
      itemId: fixture.itemId,
      institutionName: fixture.institutionName,
      holdings: fixture.investments,
    });

    expect(account).not.toBeNull();
    expect(account?.type).toBe('INVESTMENT');
    expect(account?.subtype).toBe('AGGREGATE');
    expect(account?.id).toBe(`pluggy-inv:${fixture.itemId}`);
    expect(account?.name).toBe('XP');
    expect(account?.balance).toBeCloseTo(77243.3, 2);
    expect(account?.investmentCount).toBe(4);
    expect(account?.taxNumber).toBeNull();
  });

  it('returns null when there are no eligible holdings', () => {
    expect(
      buildAggregateAccount({
        itemId: fixture.itemId,
        institutionName: 'XP',
        holdings: [
          {
            id: 'x',
            name: 'gone',
            balance: 0,
            status: 'TOTAL_WITHDRAWAL',
          },
        ],
      }),
    ).toBeNull();
  });
});
