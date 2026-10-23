import type { RequestAmount } from '@actual-app/core/server/budget/pocket-flows';

/** An entered native amount with the encoding its integer was parsed at. */
export function requestAmount(
  amount: number | null,
  currency: string,
  precision: number,
): RequestAmount | null {
  return amount === null
    ? null
    : { amount, encoding: `${currency}.${precision}` };
}
