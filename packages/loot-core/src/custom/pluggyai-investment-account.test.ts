import { describe, expect, it } from 'vitest';

import {
  isPluggyInvestmentAggregateAccountId,
  resolvePluggyLinkOffBudget,
} from './pluggyai-investment-account';

describe('pluggyai-investment-account', () => {
  it('detects synthetic aggregate ids', () => {
    expect(
      isPluggyInvestmentAggregateAccountId(
        'pluggy-inv:11111111-1111-1111-1111-111111111111',
      ),
    ).toBe(true);
    expect(
      isPluggyInvestmentAggregateAccountId(
        'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      ),
    ).toBe(false);
    expect(isPluggyInvestmentAggregateAccountId('pluggy-inv:')).toBe(false);
    expect(isPluggyInvestmentAggregateAccountId(null)).toBe(false);
  });

  it('forces off-budget for aggregate ids even when requested on-budget', () => {
    expect(
      resolvePluggyLinkOffBudget(
        'pluggy-inv:11111111-1111-1111-1111-111111111111',
        false,
      ),
    ).toBe(true);
    expect(
      resolvePluggyLinkOffBudget('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', false),
    ).toBe(false);
    expect(
      resolvePluggyLinkOffBudget('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', true),
    ).toBe(true);
  });
});
