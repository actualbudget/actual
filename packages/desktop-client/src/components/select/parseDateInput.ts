import {
  getDayMonthFormat,
  getDayMonthRegex,
  getShortYearFormat,
  getShortYearRegex,
} from '@actual-app/core/shared/months';
import { format, isValid, parse } from 'date-fns';

const SEPARATORS = /[-/.]/g;
const YEAR_FIRST = /^\d{4}-\d{1,2}-\d{1,2}$/;
const FOUR_DIGIT_YEAR = /(^|\D)\d{4}(\D|$)/;

/**
 * Parses a typed date. Any of `-`, `/` and `.` can separate the parts, but the
 * parts must follow the order of `dateFormat` unless a four digit year is first.
 */
export function parseDateInput(text: string, dateFormat: string): Date | null {
  const trimmed = text.trim();

  const isoText = trimmed.replace(SEPARATORS, '-');
  if (YEAR_FIRST.test(isoText)) {
    return parseOrNull(isoText, 'yyyy-MM-dd');
  }

  const separator = dateFormat.match(SEPARATORS)?.[0] ?? '-';
  const normalized = trimmed.replace(SEPARATORS, separator);

  // Day and month are often written with a trailing separator, like 5.12.
  const dayMonth = normalized.replace(/[-/.]$/, '');
  if (getDayMonthRegex(dateFormat).test(dayMonth)) {
    return parseOrNull(dayMonth, getDayMonthFormat(dateFormat));
  }
  if (getShortYearRegex(dateFormat).test(normalized)) {
    return parseOrNull(normalized, getShortYearFormat(dateFormat));
  }
  // date-fns would otherwise read a half-typed year like 202 as the year 0202
  if (FOUR_DIGIT_YEAR.test(normalized)) {
    return parseOrNull(normalized, dateFormat);
  }
  return null;
}

function parseOrNull(text: string, textFormat: string): Date | null {
  const date = parse(text, textFormat, new Date());
  // A day the local timezone skipped is valid but moves to the next one
  return isValid(date) &&
    stripPadding(format(date, textFormat)) === stripPadding(text)
    ? date
    : null;
}

function stripPadding(text: string) {
  return text.replace(/\b0/g, '');
}
