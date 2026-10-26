import { roundEven } from './amount-rescale';

// Bounds keep exact BigInt arithmetic small: the rate denominator is at most
// 10^15 and the input is checked for length before any pattern matching.
/** The provider an unset `exchange-rates-provider` setting selects. */
export const DEFAULT_RATE_PROVIDER = 'exchange-api';

const MAX_RATE_LENGTH = 32;
const RATE_PATTERN = /^(\d{1,12})(?:\.(\d{1,15}))?$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Validates a positive rate and returns its canonical decimal string. */
export function parseRate(input: unknown): string {
  let text: string;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input <= 0) {
      throw new Error('rate-invalid');
    }
    text = String(input);
  } else if (typeof input === 'string') {
    text = input;
  } else {
    throw new Error('rate-invalid');
  }
  if (text.length > MAX_RATE_LENGTH) {
    throw new Error('rate-invalid');
  }
  const match = RATE_PATTERN.exec(text);
  if (!match) {
    throw new Error('rate-invalid');
  }
  const whole = match[1].replace(/^0+(?=\d)/, '');
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (/^0+$/.test(whole) && fraction === '') {
    throw new Error('rate-invalid');
  }
  return fraction ? `${whole}.${fraction}` : whole;
}

function rateFraction(rate: string) {
  const [whole, fraction = ''] = parseRate(rate).split('.');
  return {
    numerator: BigInt(whole + fraction),
    denominator: 10n ** BigInt(fraction.length),
  };
}

function scale(precision: number): bigint {
  if (!Number.isInteger(precision) || precision < 0 || precision > 15) {
    throw new Error('precision-invalid');
  }
  return 10n ** BigInt(precision);
}

function toSafeInteger(value: bigint): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) {
    throw new Error('amount-out-of-range');
  }
  return result;
}

function integer(value: number): bigint {
  if (!Number.isSafeInteger(value)) {
    throw new Error('amount-invalid');
  }
  return BigInt(value);
}

/** baseInteger = bankersRound(native / 10^np / rate * 10^bp) */
export function nativeToBase(
  nativeInteger: number,
  nativePrecision: number,
  basePrecision: number,
  rate: string,
): number {
  const { numerator, denominator } = rateFraction(rate);
  return toSafeInteger(
    roundEven(
      integer(nativeInteger) * scale(basePrecision) * denominator,
      numerator * scale(nativePrecision),
    ),
  );
}

/** The exact base value of a native integer, before rounding. */
export function nativeToBaseFraction(
  nativeInteger: number,
  nativePrecision: number,
  basePrecision: number,
  rate: string,
): { numerator: bigint; denominator: bigint } {
  const { numerator, denominator } = rateFraction(rate);
  return {
    numerator: integer(nativeInteger) * scale(basePrecision) * denominator,
    denominator: numerator * scale(nativePrecision),
  };
}

/**
 * {@link nativeToBaseFraction} for any integer, including totals outside
 * the safe range; it equals it wherever the input is safe.
 */
export function bigNativeToBaseFraction(
  nativeInteger: bigint,
  nativePrecision: number,
  basePrecision: number,
  rate: string,
): { numerator: bigint; denominator: bigint } {
  const { numerator, denominator } = rateFraction(rate);
  return {
    numerator: nativeInteger * scale(basePrecision) * denominator,
    denominator: numerator * scale(nativePrecision),
  };
}

/** The exact native value of a base integer, before rounding. */
export function baseToNativeFraction(
  baseInteger: number,
  basePrecision: number,
  nativePrecision: number,
  rate: string,
): { numerator: bigint; denominator: bigint } {
  const { numerator, denominator } = rateFraction(rate);
  return {
    numerator: integer(baseInteger) * numerator * scale(nativePrecision),
    denominator: denominator * scale(basePrecision),
  };
}

/** nativeInteger = bankersRound(base / 10^bp * rate * 10^np) */
export function baseToNative(
  baseInteger: number,
  basePrecision: number,
  nativePrecision: number,
  rate: string,
): number {
  const { numerator, denominator } = rateFraction(rate);
  return toSafeInteger(
    roundEven(
      integer(baseInteger) * numerator * scale(nativePrecision),
      denominator * scale(basePrecision),
    ),
  );
}

/**
 * The reciprocal of a rate (1 / rate), rounded half-even to the 15 decimal
 * places a rate can hold. Throws `rate-invalid` when the reciprocal rounds to
 * zero or exceeds the largest storable rate.
 */
export function invertRate(rate: string): string {
  const { numerator, denominator } = rateFraction(rate);
  const digits = roundEven(denominator * 10n ** 15n, numerator)
    .toString()
    .padStart(16, '0');
  return parseRate(`${digits.slice(0, -15)}.${digits.slice(-15)}`);
}

/**
 * The shortest decimal representation (up to 15 fractional places) of
 * `1 / rate` whose own 15-decimal reciprocal equals `parseRate(rate)`.
 * Strips quantization tails such as `1.499999999999999` for stored
 * `0.666666666666667` (entered as `1.5`), falling back to `invertRate(rate)`
 * when no shorter decimal round-trips identically.
 */
export function invertRateForDisplay(rate: string): string {
  const canonical = parseRate(rate);
  const raw = invertRate(canonical);
  const [whole, fraction = ''] = raw.split('.');
  if (fraction.length === 0) return raw;
  const scaled = BigInt(whole + fraction.padEnd(15, '0'));
  for (let decimals = 0; decimals < 15; decimals++) {
    const step = 10n ** BigInt(15 - decimals);
    const rounded = roundEven(scaled, step);
    if (rounded === 0n) continue;
    const base = rounded.toString().padStart(decimals + 1, '0');
    const candidate =
      decimals === 0
        ? base
        : `${base.slice(0, -decimals)}.${base.slice(-decimals)}`;
    try {
      const formatted = parseRate(candidate);
      if (invertRate(formatted) === canonical) return formatted;
    } catch {
      continue;
    }
  }
  return raw;
}

const EFFECTIVE_RATE_DIGITS = 6;

/**
 * The rate a stored pair implies, native units per base unit, rounded
 * half-even to six significant digits; null when either amount is zero.
 */
export function effectiveRate(
  nativeInteger: number,
  nativePrecision: number,
  baseInteger: number,
  basePrecision: number,
): string | null {
  const native = integer(nativeInteger);
  const base = integer(baseInteger);
  if (native === 0n || base === 0n) return null;
  const numerator = (native < 0n ? -native : native) * scale(basePrecision);
  const denominator = (base < 0n ? -base : base) * scale(nativePrecision);
  // Shift by 10^shift so the rounded quotient has exactly six digits.
  const max = 10n ** BigInt(EFFECTIVE_RATE_DIGITS);
  let shift =
    EFFECTIVE_RATE_DIGITS -
    (String(numerator).length - String(denominator).length);
  const quotientAt = (k: number) =>
    k >= 0
      ? roundEven(numerator * 10n ** BigInt(k), denominator)
      : roundEven(numerator, denominator * 10n ** BigInt(-k));
  let quotient = quotientAt(shift);
  while (quotient >= max) quotient = quotientAt(--shift);
  while (quotient < max / 10n) quotient = quotientAt(++shift);
  if (shift <= 0) return String(quotient * 10n ** BigInt(-shift));
  const digits = String(quotient).padStart(shift + 1, '0');
  const whole = digits.slice(0, -shift);
  const fraction = digits.slice(-shift).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}
export function isValidDate(date: unknown): date is string {
  if (typeof date !== 'string' || !DATE_PATTERN.test(date)) {
    return false;
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

/** Midnight UTC for a date-only value, matching date-only storage. */
export function utcMidnight(date: string): string {
  if (!isValidDate(date)) {
    throw new Error('date-invalid');
  }
  return `${date}T00:00:00.000Z`;
}

/** True only for the canonical `toISOString()` form, so string order is time order. */
export function isCanonicalTimestamp(timestamp: unknown): timestamp is string {
  if (typeof timestamp !== 'string') return false;
  const parsed = new Date(timestamp);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === timestamp;
}

/** Last representable instant of a date-only value in UTC. */
export function utcEndOfDay(date: string): string {
  if (!isValidDate(date)) {
    throw new Error('date-invalid');
  }
  return `${date}T23:59:59.999Z`;
}

export function utcDay(timestamp: string): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function addUtcDays(date: string, days: number): string {
  const parsed = new Date(utcMidnight(date));
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}
