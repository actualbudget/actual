import { MAX_SAFE_NUMBER } from '@actual-app/core/shared/util';
import type { ForecastInflation } from '@actual-app/core/types/models/forecast';
import {
  addYears,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
} from 'date-fns';

export function readForecastInflation(
  assumptions: ForecastInflation | undefined,
): ForecastInflation | undefined {
  if (!assumptions) {
    return undefined;
  }
  const { anchorDate, inflationRate } = assumptions;
  if (
    typeof anchorDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(anchorDate) ||
    !Number.isFinite(inflationRate) ||
    inflationRate < 0 ||
    inflationRate > 1
  ) {
    return undefined;
  }
  const parsed = parseISO(anchorDate);
  if (!isValid(parsed) || format(parsed, 'yyyy-MM-dd') !== anchorDate) {
    return undefined;
  }
  return { anchorDate, inflationRate };
}

export function forecastPurchasingPower(
  amount: number,
  date: string,
  { anchorDate, inflationRate }: ForecastInflation,
) {
  if (date === anchorDate || inflationRate === 0) {
    return amount;
  }

  const anchor = parseISO(anchorDate);
  const target = parseISO(date);
  let years = target.getFullYear() - anchor.getFullYear();
  if (addYears(anchor, years) > target) {
    years--;
  }
  // Use signed anniversary years so every point uses the same price level,
  // including leap years. A February 29 anniversary can fall on February 28.
  const anniversary = addYears(anchor, years);
  const nextAnniversary = addYears(anchor, years + 1);
  const fraction =
    differenceInCalendarDays(target, anniversary) /
    differenceInCalendarDays(nextAnniversary, anniversary);

  return Math.round(amount / (1 + inflationRate) ** (years + fraction));
}

export function isDisplayableForecastBalance(balance: number) {
  return Number.isInteger(balance) && Math.abs(balance) <= MAX_SAFE_NUMBER;
}
