import { describe, expect, it } from 'vitest';

import { mergeConditionalPrivacyFilterProps } from '#components/PrivacyFilter';

describe('mergeConditionalPrivacyFilterProps', () => {
  it('preserves disabled privacy filters', () => {
    expect(mergeConditionalPrivacyFilterProps({}, false)).toBe(false);

    expect(mergeConditionalPrivacyFilterProps({}, undefined)).toBeUndefined();
  });

  it('uses default props when enabled', () => {
    const defaults = { activationFilters: [true] };

    expect(mergeConditionalPrivacyFilterProps(defaults, true)).toBe(defaults);
  });

  it('merges activation filters and style properties', () => {
    const result = mergeConditionalPrivacyFilterProps(
      {
        activationFilters: [true],
        style: { color: 'red', opacity: 0.5 },
      },
      {
        activationFilters: [false],
        style: { color: 'blue' },
      },
    );

    expect(result).toEqual({
      activationFilters: [true, false],
      style: { color: 'blue', opacity: 0.5 },
    });
  });
});
