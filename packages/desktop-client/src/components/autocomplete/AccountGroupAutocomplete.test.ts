import { describe, expect, it } from 'vitest';

import {
  filterGroupSuggestions,
  NEW_ACCOUNT_GROUP_ID,
} from './AccountGroupAutocomplete';

const suggestions = [
  { id: 'savings', name: 'Savings' },
  { id: 'cards', name: 'Credit Cards' },
];

describe('filterGroupSuggestions', () => {
  it('filters groups by name without a create row when creating is off', () => {
    expect(filterGroupSuggestions(suggestions, 'sav', false)).toEqual([
      { id: 'savings', name: 'Savings' },
    ]);
    expect(filterGroupSuggestions(suggestions, 'Holiday', false)).toEqual([]);
  });

  it('adds a create row for a new name when creating is on', () => {
    expect(filterGroupSuggestions(suggestions, ' Holiday ', true)).toEqual([
      { id: NEW_ACCOUNT_GROUP_ID, name: 'Holiday' },
    ]);
  });

  it('skips the create row for an empty value or an exact match', () => {
    expect(filterGroupSuggestions(suggestions, '', true)).toEqual(suggestions);
    expect(filterGroupSuggestions(suggestions, 'savings', true)).toEqual([
      { id: 'savings', name: 'Savings' },
    ]);
  });
});
