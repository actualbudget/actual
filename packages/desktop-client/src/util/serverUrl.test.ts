import { describe, expect, it } from 'vitest';

import { isSameServerUrl, normalizeServerUrl } from './serverUrl';

describe('normalizeServerUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com'],
    ['http://example.com:5006', 'http://example.com:5006'],
    ['https://example.com/budget', 'https://example.com/budget'],
  ])('keeps %s as it is', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
  });

  it.each([
    ['example.com', 'https://example.com'],
    ['example.com:5006', 'https://example.com:5006'],
    ['localhost:5006', 'https://localhost:5006'],
  ])('defaults %s to https', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
  });

  it.each(['Https://example.com', 'HTTPS://example.com', 'hTtP://example.com'])(
    'does not add a second scheme to %s',
    input => {
      const result = normalizeServerUrl(input);
      expect(result.match(/https?:\/\//gi)).toHaveLength(1);
      expect(result).toBe(
        input.replace(/^https?:\/\//i, scheme => scheme.toLowerCase()),
      );
    },
  );

  it('trims surrounding whitespace', () => {
    expect(normalizeServerUrl('  https://example.com  ')).toBe(
      'https://example.com',
    );
    expect(normalizeServerUrl(' example.com ')).toBe('https://example.com');
  });

  it('returns an empty string when there is nothing to connect to', () => {
    expect(normalizeServerUrl('')).toBe('');
    expect(normalizeServerUrl('   ')).toBe('');
  });
});

describe('isSameServerUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com/'],
    ['https://Example.com', 'https://example.com'],
    ['https://example.com:443', 'https://example.com'],
    ['http://localhost:5006/budget/', 'http://localhost:5006/budget'],
  ])('treats %s and %s as the same server', (a, b) => {
    expect(isSameServerUrl(a, b)).toBe(true);
  });

  it.each([
    ['https://example.com', 'http://example.com'],
    ['https://example.com', 'https://example.com:5006'],
    ['https://example.com/a', 'https://example.com/A'],
    ['https://example.com', null],
    [null, null],
  ])('treats %s and %s as different servers', (a, b) => {
    expect(isSameServerUrl(a, b)).toBe(false);
  });
});
