import { escapeAqlString, unescapeAqlString } from './query';

describe('escapeAqlString', () => {
  it.each(['plain', '$x', ':x', 'a:b', 'a\\:b', 'a\\$b', '\\:x', '\\\\$x'])(
    'makes %s a literal that reads back unchanged',
    value => {
      const escaped = escapeAqlString(value);

      expect(escaped).not.toMatch(/^[$:]/);
      expect(unescapeAqlString(escaped)).toBe(value);
    },
  );
});
