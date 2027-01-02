import {
  defaultBudgetFormats,
  detectBudgetFormats,
  detectDateFormat,
  detectFirstDayOfWeek,
} from './budgetFormats';

describe('detectDateFormat', () => {
  it.each([
    ['en-US', 'MM/dd/yyyy'],
    ['en-GB', 'dd/MM/yyyy'],
    ['fr-FR', 'dd/MM/yyyy'],
    ['de-DE', 'dd.MM.yyyy'],
    ['nl-NL', 'dd-MM-yyyy'],
    ['sv-SE', 'yyyy-MM-dd'],
  ])('uses the format %s writes dates in', (locale, expected) => {
    expect(detectDateFormat(locale)).toBe(expected);
  });

  it.each([
    // 2001/02/03
    ['ja-JP', 'yyyy-MM-dd'],
    // 2001. 02. 03.
    ['hu-HU', 'yyyy-MM-dd'],
  ])(
    'keeps the field order of %s where its separator is not supported',
    (locale, expected) => {
      expect(detectDateFormat(locale)).toBe(expected);
    },
  );

  it('falls back to the default for a locale it cannot read', () => {
    expect(detectDateFormat('not a locale')).toBe(
      defaultBudgetFormats.dateFormat,
    );
  });
});

describe('detectFirstDayOfWeek', () => {
  it.each([
    ['en-US', '0'],
    ['en-GB', '1'],
    ['de-DE', '1'],
    // A language alone: Germany is its likely region
    ['de', '1'],
    // A region the language has no formats of its own for
    ['en-RU', '1'],
    ['de-US', '0'],
  ])('uses the first day of the week of %s', (locale, expected) => {
    expect(detectFirstDayOfWeek(locale)).toBe(expected);
  });

  it('falls back to Sunday for a locale it cannot read', () => {
    expect(detectFirstDayOfWeek('not a locale')).toBe('0');
  });
});

describe('detectBudgetFormats', () => {
  it('gives every format for a locale', () => {
    expect(detectBudgetFormats('de-DE')).toEqual({
      dateFormat: 'dd.MM.yyyy',
      numberFormat: 'dot-comma',
      firstDayOfWeekIdx: '1',
    });
  });
});
