import {
  clearExpiredSessions,
  getAccountDb,
  getActiveLoginMethod,
  getLoginMethod,
  getServerPrefs,
  getSession,
  getUserInfo,
  getUserPermission,
  hasPermission,
  isAdmin,
  listLoginMethods,
  needsBootstrap,
  setServerPrefs,
} from './account-db';

const ADMIN_ID = 'account-db-test-admin';
const DISABLED_ID = 'account-db-test-disabled';
const PREF_KEY = 'account-db-test-pref';

function insertAuthRow(method: string, active: number) {
  getAccountDb().mutate(
    'INSERT INTO auth (method, display_name, extra_data, active) VALUES (?, ?, ?, ?)',
    [method, method, '', active],
  );
}

function insertUser(id: string, role: string, enabled: number) {
  getAccountDb().mutate(
    'INSERT INTO users (id, user_name, display_name, enabled, owner, role) VALUES (?, ?, ?, ?, 0, ?)',
    [id, id, id, enabled, role],
  );
}

function insertSession(token: string, userId: string, expiresAt: number) {
  getAccountDb().mutate(
    'INSERT INTO sessions (token, expires_at, user_id, auth_method) VALUES (?, ?, ?, ?)',
    [token, expiresAt, userId, 'password'],
  );
}

beforeEach(() => {
  const db = getAccountDb();
  db.mutate('DELETE FROM auth');
  db.mutate('DELETE FROM sessions WHERE user_id IN (?, ?)', [
    ADMIN_ID,
    DISABLED_ID,
  ]);
  db.mutate('DELETE FROM users WHERE id IN (?, ?)', [ADMIN_ID, DISABLED_ID]);
  db.mutate('DELETE FROM server_prefs WHERE key = ?', [PREF_KEY]);
});

afterEach(() => {
  const db = getAccountDb();
  db.mutate('DELETE FROM auth');
  db.mutate('DELETE FROM sessions WHERE user_id IN (?, ?)', [
    ADMIN_ID,
    DISABLED_ID,
  ]);
  db.mutate('DELETE FROM users WHERE id IN (?, ?)', [ADMIN_ID, DISABLED_ID]);
  db.mutate('DELETE FROM server_prefs WHERE key = ?', [PREF_KEY]);
});

describe('account-db', () => {
  it('reports bootstrap state and login methods from the auth table', () => {
    expect(needsBootstrap()).toBe(true);
    expect(getActiveLoginMethod()).toBeUndefined();
    expect(listLoginMethods()).toEqual([]);

    insertAuthRow('password', 0);
    insertAuthRow('openid', 1);

    expect(needsBootstrap()).toBe(false);
    expect(getActiveLoginMethod()).toBe('openid');
    expect(listLoginMethods()).toEqual(
      expect.arrayContaining([
        { method: 'password', active: 0, displayName: 'password' },
        { method: 'openid', active: 1, displayName: 'openid' },
      ]),
    );
    expect(getLoginMethod({ body: { loginMethod: 'password' } })).toBe(
      'password',
    );
    expect(getLoginMethod({ body: { loginMethod: 'header' } })).toBe('openid');
    expect(getLoginMethod()).toBe('openid');
  });

  it('reads user info and permissions', () => {
    insertUser(ADMIN_ID, 'ADMIN', 1);

    expect(getUserInfo(ADMIN_ID)).toMatchObject({
      id: ADMIN_ID,
      role: 'ADMIN',
      enabled: 1,
    });
    expect(getUserInfo('account-db-test-missing')).toBeNull();
    expect(getUserPermission(ADMIN_ID)).toBe('ADMIN');
    expect(getUserPermission('account-db-test-missing')).toBe('');
    expect(isAdmin(ADMIN_ID)).toBe(true);
    expect(hasPermission(ADMIN_ID, 'BASIC')).toBe(false);
  });

  it('only returns sessions for enabled users', () => {
    insertUser(ADMIN_ID, 'ADMIN', 1);
    insertUser(DISABLED_ID, 'BASIC', 0);
    insertSession('account-db-test-token', ADMIN_ID, -1);
    insertSession('account-db-test-disabled-token', DISABLED_ID, -1);

    expect(getSession('account-db-test-token')).toMatchObject({
      token: 'account-db-test-token',
      user_id: ADMIN_ID,
      auth_method: 'password',
    });
    expect(getSession('account-db-test-disabled-token')).toBeNull();
    expect(getSession('account-db-test-missing-token')).toBeNull();
  });

  it('round-trips server prefs and overwrites existing keys', () => {
    setServerPrefs({ [PREF_KEY]: 'first' });
    expect(getServerPrefs()[PREF_KEY]).toBe('first');

    setServerPrefs({ [PREF_KEY]: 'second' });
    expect(getServerPrefs()[PREF_KEY]).toBe('second');

    setServerPrefs(null);
    expect(getServerPrefs()[PREF_KEY]).toBe('second');
  });

  it('clears only sessions expired more than an hour ago', () => {
    insertUser(ADMIN_ID, 'ADMIN', 1);
    const now = Math.floor(Date.now() / 1000);
    insertSession('account-db-test-old-token', ADMIN_ID, now - 7200);
    insertSession('account-db-test-recent-token', ADMIN_ID, now - 60);
    insertSession('account-db-test-never-token', ADMIN_ID, -1);

    clearExpiredSessions();

    expect(getSession('account-db-test-old-token')).toBeNull();
    expect(getSession('account-db-test-recent-token')).not.toBeNull();
    expect(getSession('account-db-test-never-token')).not.toBeNull();
  });
});
