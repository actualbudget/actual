import {
  defaultBudgetFormats,
  detectBudgetFormats,
  detectDateFormat,
  detectFirstDayOfWeek,
  detectNumberFormat,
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

describe('detectNumberFormat', () => {
  it.each([
    ['en-US', 'comma-dot'],
    ['en-GB', 'comma-dot'],
    ['de-DE', 'dot-comma'],
    ['fr-FR', 'space-comma'],
    ['sv-SE', 'space-comma'],
    ['de-CH', 'apostrophe-dot'],
    ['en-IN', 'comma-dot-in'],
  ])('uses the separators of %s', (locale, expected) => {
    expect(detectNumberFormat(locale)).toBe(expected);
  });

  it.each([
    ['a straight apostrophe', "'"],
    ['a right single quotation mark', '\u2019'],
  ])('reads thousands grouped with %s', (_name, groupSeparator) => {
    // Locale data writes Swiss numbers with one or the other, depending on
    // its version
    const formatToParts = vi
      .spyOn(Intl.NumberFormat.prototype, 'formatToParts')
      .mockReturnValue([
        { type: 'integer', value: '1' },
        { type: 'group', value: groupSeparator },
        { type: 'integer', value: '234' },
        { type: 'group', value: groupSeparator },
        { type: 'integer', value: '567' },
        { type: 'decimal', value: '.' },
        { type: 'fraction', value: '89' },
      ]);
    try {
      expect(detectNumberFormat('de-CH')).toBe('apostrophe-dot');
    } finally {
      formatToParts.mockRestore();
    }
  });

  it('reads Swiss French numbers, which mark decimals with a comma', () => {
    // Plain numbers are written 1'234'567,89 there, and money 1'234'567.89
    const formatToParts = vi
      .spyOn(Intl.NumberFormat.prototype, 'formatToParts')
      .mockReturnValue([
        { type: 'integer', value: '1' },
        { type: 'group', value: "'" },
        { type: 'integer', value: '234' },
        { type: 'group', value: "'" },
        { type: 'integer', value: '567' },
        { type: 'decimal', value: ',' },
        { type: 'fraction', value: '89' },
      ]);
    try {
      expect(detectNumberFormat('fr-CH')).toBe('apostrophe-dot');
    } finally {
      formatToParts.mockRestore();
    }
  });

  it('falls back to the default for a locale it cannot read', () => {
    expect(detectNumberFormat('not a locale')).toBe(
      defaultBudgetFormats.numberFormat,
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
