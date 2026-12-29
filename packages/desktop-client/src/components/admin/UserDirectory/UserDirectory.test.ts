import { describe, expect, it } from 'vitest';

import { userMatchesFilter } from './UserDirectory';

describe('userMatchesFilter', () => {
  it('matches on display name, user name, and role', () => {
    const user = { displayName: 'Jane Doe', userName: 'jane', role: 'admin' };
    expect(userMatchesFilter(user, 'jane')).toBe(true);
    expect(userMatchesFilter(user, 'DOE')).toBe(true);
    expect(userMatchesFilter(user, 'adm')).toBe(true);
    expect(userMatchesFilter(user, 'zzz')).toBe(false);
  });

  it('does not crash when displayName is null', () => {
    const user = { displayName: null, userName: 'jane', role: 'admin' };
    expect(userMatchesFilter(user, 'jane')).toBe(true);
    expect(userMatchesFilter(user, 'zzz')).toBe(false);
  });

  it('does not crash when role is null', () => {
    const user = { displayName: 'Jane Doe', userName: 'jane', role: null };
    expect(userMatchesFilter(user, 'jane')).toBe(true);
    expect(userMatchesFilter(user, 'zzz')).toBe(false);
  });

  it('does not crash when displayName and role are both null', () => {
    const user = { displayName: null, userName: 'jane', role: null };
    expect(userMatchesFilter(user, 'jane')).toBe(true);
    expect(userMatchesFilter(user, 'zzz')).toBe(false);
  });
});
