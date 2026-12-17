import { detectNumberFormat } from '@actual-app/core/shared/util';
import type { NumberFormats } from '@actual-app/core/shared/util';

export { detectNumberFormat };

export const dateFormats = [
  { value: 'MM/dd/yyyy', label: 'MM/DD/YYYY' },
  { value: 'dd/MM/yyyy', label: 'DD/MM/YYYY' },
  { value: 'yyyy-MM-dd', label: 'YYYY-MM-DD' },
  { value: 'MM.dd.yyyy', label: 'MM.DD.YYYY' },
  { value: 'dd.MM.yyyy', label: 'DD.MM.YYYY' },
  { value: 'dd-MM-yyyy', label: 'DD-MM-YYYY' },
] as const;

export type DateFormat = (typeof dateFormats)[number]['value'];

export type BudgetFormats = {
  dateFormat: DateFormat;
  numberFormat: NumberFormats;
  // '0' is Sunday, as the `firstDayOfWeekIdx` preference stores it
  firstDayOfWeekIdx: string;
};

// What a budget gets when nothing can be told from the locale
export const defaultBudgetFormats: BudgetFormats = {
  dateFormat: 'MM/dd/yyyy',
  numberFormat: 'comma-dot',
  firstDayOfWeekIdx: '0',
};

const dateFieldPatterns = { day: 'dd', month: 'MM', year: 'yyyy' } as const;

function isDateField(
  part: Intl.DateTimeFormatPart,
): part is Intl.DateTimeFormatPart & { type: keyof typeof dateFieldPatterns } {
  return part.type in dateFieldPatterns;
}

function getFieldOrder(dateFormat: string) {
  return dateFormat.split(/[^A-Za-z]+/).join(' ');
}

/**
 * The supported date format closest to how the locale writes a short date:
 * the same fields and separator where that is one of them, else the first
 * with the fields in the same order.
 */
export function detectDateFormat(locale?: string): DateFormat {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      // The supported formats are all Gregorian dates in Latin digits
      calendar: 'gregory',
      numberingSystem: 'latn',
    }).formatToParts(new Date(2001, 1, 3));
  } catch {
    return defaultBudgetFormats.dateFormat;
  }

  const firstFieldIndex = parts.findIndex(isDateField);
  const fieldPatterns = parts
    .filter(isDateField)
    .map(part => dateFieldPatterns[part.type]);
  const separator = parts
    .slice(firstFieldIndex + 1)
    .find(part => part.type === 'literal')
    ?.value.trim();

  const localeFormat = fieldPatterns.join(separator ?? '');
  const localeFieldOrder = fieldPatterns.join(' ');

  return (
    dateFormats.find(format => format.value === localeFormat)?.value ??
    dateFormats.find(format => getFieldOrder(format.value) === localeFieldOrder)
      ?.value ??
    defaultBudgetFormats.dateFormat
  );
}

type WeekInfo = { firstDay?: number };

// Not every browser has it, and one or the other where they do
type LocaleWithWeekInfo = Intl.Locale & {
  getWeekInfo?: () => WeekInfo;
  weekInfo?: WeekInfo;
};

/**
 * The day the locale's week starts on, as the `firstDayOfWeekIdx` preference
 * stores it. Sunday where the browser cannot tell.
 */
export function detectFirstDayOfWeek(locale?: string): string {
  try {
    // The locale as it was given: resolving it to one the browser has
    // formats for can drop its region, and drops what it says of the week.
    // The device's own is resolved only where none was given
    const localeTag =
      locale ?? new Intl.DateTimeFormat().resolvedOptions().locale;
    // A language alone says little about the week: its likely region does
    const localeInfo: LocaleWithWeekInfo = new Intl.Locale(
      localeTag,
    ).maximize();
    const weekInfo = localeInfo.getWeekInfo?.() ?? localeInfo.weekInfo;
    const firstDay = weekInfo?.firstDay;

    // Monday is 1 and Sunday 7
    if (
      firstDay != null &&
      Number.isInteger(firstDay) &&
      firstDay >= 1 &&
      firstDay <= 7
    ) {
      return String(firstDay % 7);
    }
  } catch {
    // An unknown locale: the default will do
  }

  return defaultBudgetFormats.firstDayOfWeekIdx;
}

export function detectBudgetFormats(locale?: string): BudgetFormats {
  return {
    dateFormat: detectDateFormat(locale),
    numberFormat: detectNumberFormat(locale),
    firstDayOfWeekIdx: detectFirstDayOfWeek(locale),
  };
}
