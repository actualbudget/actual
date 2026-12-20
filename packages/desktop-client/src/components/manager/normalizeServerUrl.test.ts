import { normalizeServerUrl } from './normalizeServerUrl';

describe('normalizeServerUrl', () => {
  it('adds https:// when no scheme is given', () => {
    expect(normalizeServerUrl('example.com')).toBe('https://example.com');
  });

  it('keeps http:// and https:// addresses as they are', () => {
    expect(normalizeServerUrl('http://localhost:5006')).toBe(
      'http://localhost:5006',
    );
    expect(normalizeServerUrl('https://example.com')).toBe(
      'https://example.com',
    );
  });

  it('does not add a second scheme when the first letter is capitalised', () => {
    expect(normalizeServerUrl('Https://example.com')).toBe(
      'https://example.com',
    );
    expect(normalizeServerUrl('HTTP://192.168.1.10:5006')).toBe(
      'http://192.168.1.10:5006',
    );
  });

  it('only lower-cases the scheme, not the rest of the address', () => {
    expect(normalizeServerUrl('Https://Example.com/Budget')).toBe(
      'https://Example.com/Budget',
    );
  });

  it('ignores spaces around the address', () => {
    expect(normalizeServerUrl('  example.com ')).toBe('https://example.com');
  });
});
