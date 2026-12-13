import {
  DEFAULT_KEY_DERIVATION,
  isOutdatedKeyDerivation,
  LEGACY_KEY_DERIVATION,
  parseKeyDerivation,
} from './kdf';

describe('parseKeyDerivation', () => {
  it('treats a key without stored settings as a legacy key', () => {
    expect(parseKeyDerivation(undefined)).toEqual(LEGACY_KEY_DERIVATION);
    expect(parseKeyDerivation(null)).toEqual(LEGACY_KEY_DERIVATION);
  });

  it('reads stored settings', () => {
    expect(parseKeyDerivation(DEFAULT_KEY_DERIVATION)).toEqual(
      DEFAULT_KEY_DERIVATION,
    );
  });

  it.each([
    ['an unknown algorithm', { algorithm: 'argon2id', iterations: 220000 }],
    ['too few iterations', { algorithm: 'pbkdf2-sha512', iterations: 1 }],
    ['too many iterations', { algorithm: 'pbkdf2-sha512', iterations: 1e9 }],
    [
      'fractional iterations',
      { algorithm: 'pbkdf2-sha512', iterations: 1e5 + 0.5 },
    ],
    [
      'non-numeric iterations',
      { algorithm: 'pbkdf2-sha512', iterations: '220000' },
    ],
    ['a non-object', 'pbkdf2-sha512'],
  ])('rejects %s', (_, value) => {
    expect(parseKeyDerivation(value)).toBeNull();
  });
});

describe('isOutdatedKeyDerivation', () => {
  it('flags legacy keys only', () => {
    expect(isOutdatedKeyDerivation(LEGACY_KEY_DERIVATION)).toBe(true);
    expect(isOutdatedKeyDerivation(DEFAULT_KEY_DERIVATION)).toBe(false);
    expect(isOutdatedKeyDerivation(null)).toBe(false);
  });
});
