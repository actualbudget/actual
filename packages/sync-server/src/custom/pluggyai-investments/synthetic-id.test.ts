import { describe, expect, it } from 'vitest';

import {
  isSyntheticInvestmentAccountId,
  parseSyntheticAccountId,
  toSyntheticAccountId,
} from './synthetic-id';

describe('synthetic investment account id', () => {
  const itemId = '11111111-1111-1111-1111-111111111111';

  it('round-trips itemId', () => {
    const synthetic = toSyntheticAccountId(itemId);
    expect(synthetic).toBe(`pluggy-inv:${itemId}`);
    expect(parseSyntheticAccountId(synthetic)).toBe(itemId);
    expect(isSyntheticInvestmentAccountId(synthetic)).toBe(true);
  });

  it('rejects ids without the prefix', () => {
    expect(parseSyntheticAccountId(itemId)).toBeNull();
    expect(isSyntheticInvestmentAccountId(itemId)).toBe(false);
  });

  it('rejects empty itemId', () => {
    expect(() => toSyntheticAccountId('')).toThrow(/itemId/i);
    expect(() => toSyntheticAccountId('   ')).toThrow(/itemId/i);
    expect(parseSyntheticAccountId('pluggy-inv:')).toBeNull();
    expect(parseSyntheticAccountId('pluggy-inv:   ')).toBeNull();
  });

  it('does not collide with a normal Pluggy account UUID', () => {
    expect(
      isSyntheticInvestmentAccountId('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'),
    ).toBe(false);
  });
});
