import {
  isValidRangeRequest,
  parseDecimal,
  retryAfterAt,
  roundDiv,
} from './rate-provider';

it('parses Retry-After as delta seconds or an HTTP date', () => {
  const now = Date.parse('2026-10-17T12:00:00Z');
  expect(retryAfterAt('30', now)).toBe(now + 30000);
  expect(retryAfterAt('Sat, 17 Oct 2026 12:05:00 GMT', now)).toBe(now + 300000);
  expect(retryAfterAt(null, now)).toBe(now + 3600000);
  expect(retryAfterAt('soon', now)).toBe(now + 3600000);
});

it('rounds half to even and parses exponents', () => {
  expect(roundDiv(5n, 2n)).toBe(2n);
  expect(roundDiv(7n, 2n)).toBe(4n);
  expect(parseDecimal('1.5e-7')).toEqual({ mantissa: 15n, scale: 8 });
});

it('validates date-range requests', () => {
  expect(
    isValidRangeRequest({
      base: 'EUR',
      quote: 'GBP',
      from: '2016-01-01',
      to: '2016-12-31',
    }),
  ).toBe(true);
  expect(
    isValidRangeRequest({
      base: 'EUR',
      quote: 'GBP',
      from: '2016-12-31',
      to: '2016-01-01',
    }),
  ).toBe(false);
  expect(
    isValidRangeRequest({
      base: 'EUR',
      quote: 'GBP',
      from: '2016-01-01',
      to: '2099-01-01',
    }),
  ).toBe(false);
  expect(
    isValidRangeRequest({
      base: 'EUR',
      quote: 'EUR',
      from: '2016-01-01',
      to: '2016-01-02',
    }),
  ).toBe(false);
});
