import { join, resolve } from 'node:path';

import { bootstrapOpenId } from './accounts/openid';
import type { ConfigParameter } from './accounts/openid';
import {
  bootstrapPassword,
  hashPassword,
  isValidPassword,
  loginWithPassword,
  setPasswordHash,
  verifyPassword,
} from './accounts/password';
import type { PasswordResponse } from './accounts/password';
import { openDatabase } from './db';
import type { WrappedDatabase } from './db';
import { config } from './load-config';

export type LoginSettings = {
  password?: unknown;
  openId?: ConfigParameter;
};

export type SessionRow = {
  token: string;
  expires_at: number | null;
  user_id: string;
  auth_method: string | null;
};

export type UserRow = {
  id: string;
  user_name: string | null;
  display_name: string | null;
  role: string | null;
  enabled: number;
  owner: number;
};

type AuthMethodRow = {
  method: string;
  display_name: string | null;
  active: number | null;
};

let _accountDb: WrappedDatabase | undefined;

export function getAccountDb(): WrappedDatabase {
  if (_accountDb === undefined) {
    const dbPath = join(resolve(config.get('serverFiles')), 'account.sqlite');
    _accountDb = openDatabase(dbPath);
  }

  return _accountDb;
}

export function needsBootstrap(): boolean {
  const accountDb = getAccountDb();
  const rows = accountDb.all('SELECT * FROM auth');
  return rows.length === 0;
}

export function listLoginMethods(): {
  method: string;
  active: number | null;
  displayName: string | null;
}[] {
  const accountDb = getAccountDb();
  const rows = accountDb.all<AuthMethodRow>(
    'SELECT method, display_name, active FROM auth',
  );
  const isEnforced = isOpenIdEnforced();
  return rows
    .filter(f => !isEnforced || f.method === 'openid')
    .map(r => ({
      method: r.method,
      active: r.active,
      displayName: r.display_name,
    }));
}

export function getActiveLoginMethod(): string | undefined {
  const accountDb = getAccountDb();
  const row = accountDb.first<{ method: string }>(
    'SELECT method FROM auth WHERE active = 1',
  );
  return row?.method;
}

// Enforcement only applies once OpenID is the active method, so a server that
// has not been moved to OpenID cannot lock itself out.
export function isOpenIdEnforced(): boolean {
  return Boolean(
    config.get('enforceOpenId') && getActiveLoginMethod() === 'openid',
  );
}

/*
 * Get the Login Method in the following order
 * req (the frontend can say which method in the case it wants to resort to forcing password auth)
 * config options
 * fall back to using password
 */
export function getLoginMethod(req?: {
  body?: { loginMethod?: unknown } | null;
}): string {
  const requestedMethod = req?.body?.loginMethod;
  if (
    typeof requestedMethod === 'string' &&
    requestedMethod &&
    config.get('allowedLoginMethods').includes(requestedMethod)
  ) {
    const accountDb = getAccountDb();
    const row = accountDb.first<{ method: string }>(
      'SELECT method FROM auth WHERE method = ?',
      [requestedMethod],
    );
    if (row) return requestedMethod;
  }

  //BY-PASS ANY OTHER CONFIGURATION TO ENSURE HEADER AUTH
  if (
    config.get('loginMethod') === 'header' &&
    config.get('allowedLoginMethods').includes('header')
  ) {
    return config.get('loginMethod');
  }

  const activeMethod = getActiveLoginMethod();
  return activeMethod || config.get('loginMethod');
}

export async function bootstrap(
  loginSettings: LoginSettings | null | undefined,
  forced = false,
): Promise<PasswordResponse> {
  if (!loginSettings) {
    return { error: 'invalid-login-settings' };
  }
  const passEnabled = 'password' in loginSettings;
  const openIdEnabled = 'openId' in loginSettings;

  const accountDb = getAccountDb();

  let passwordHash: string | undefined;
  let validatedPassword: string | undefined;
  if (passEnabled) {
    if (!isValidPassword(loginSettings.password)) {
      return { error: 'invalid-password' };
    }
    validatedPassword = loginSettings.password;
    passwordHash = await hashPassword(validatedPassword);
  }

  accountDb.mutate('BEGIN TRANSACTION');
  try {
    const { countOfOwner } = accountDb.first<{ countOfOwner: number }>(
      `SELECT count(*) as countOfOwner
   FROM users
   WHERE users.user_name <> '' and users.owner = 1`,
    ) ?? { countOfOwner: 0 };

    if (!forced && (!openIdEnabled || countOfOwner > 0)) {
      if (!needsBootstrap()) {
        accountDb.mutate('ROLLBACK');
        return { error: 'already-bootstrapped' };
      }
    }

    if (!passEnabled && !openIdEnabled) {
      accountDb.mutate('ROLLBACK');
      return { error: 'no-auth-method-selected' };
    }

    if (passEnabled && openIdEnabled && !forced) {
      accountDb.mutate('ROLLBACK');
      return { error: 'max-one-method-allowed' };
    }

    if (passEnabled && passwordHash) {
      setPasswordHash(passwordHash);
    }

    if (openIdEnabled && forced) {
      const { error } = await bootstrapOpenId(loginSettings.openId ?? {});
      if (error) {
        accountDb.mutate('ROLLBACK');
        return { error };
      }
    }

    accountDb.mutate('COMMIT');
    return validatedPassword ? await loginWithPassword(validatedPassword) : {};
  } catch (error) {
    accountDb.mutate('ROLLBACK');
    throw error;
  }
}

export function isAdmin(userId: string): boolean {
  return hasPermission(userId, 'ADMIN');
}

export function hasPermission(userId: string, permission: string): boolean {
  return getUserPermission(userId) === permission;
}

export async function enableOpenID(
  loginSettings: LoginSettings | null | undefined,
): Promise<{ error?: string } | undefined> {
  if (!loginSettings?.openId) {
    return { error: 'invalid-login-settings' };
  }

  const { error } = (await bootstrapOpenId(loginSettings.openId)) || {};
  if (error) {
    return { error };
  }

  getAccountDb().transaction(() => {
    getAccountDb().mutate('DELETE FROM sessions');
    getAccountDb().mutate('DELETE FROM api_keys');
  });
}

export async function disableOpenID(
  loginSettings: LoginSettings | null | undefined,
): Promise<{ error?: string } | undefined> {
  if (!loginSettings?.password) {
    return { error: 'invalid-login-settings' };
  }

  const accountDb = getAccountDb();
  const row = accountDb.first<{ extra_data: string | null }>(
    'SELECT extra_data FROM auth WHERE method = ?',
    ['password'],
  );
  const passwordHash = row?.extra_data;

  if (!passwordHash) {
    return { error: 'invalid-password' };
  }

  if (!isValidPassword(loginSettings.password)) {
    return { error: 'invalid-password' };
  }
  const password = loginSettings.password;

  const confirmed = await verifyPassword(password, passwordHash);

  if (!confirmed) {
    return { error: 'invalid-password' };
  }

  const { error } = await bootstrapPassword(password);
  if (error) {
    return { error };
  }

  try {
    accountDb.transaction(() => {
      accountDb.mutate('DELETE FROM sessions');
      accountDb.mutate('DELETE FROM api_keys');
      accountDb.mutate(
        `DELETE FROM user_access
                              WHERE user_access.user_id IN (
                                  SELECT users.id
                                  FROM users
                                  WHERE users.user_name <> ?
                              );`,
        [''],
      );
      accountDb.mutate('DELETE FROM users WHERE user_name <> ?', ['']);
      accountDb.mutate('DELETE FROM auth WHERE method = ?', ['openid']);
    });
  } catch (err) {
    console.error('Error cleaning up openid information:', err);
    return { error: 'database-error' };
  }
}

export function getSession(token: string): SessionRow | null {
  const accountDb = getAccountDb();
  return accountDb.first<SessionRow>(
    `SELECT sessions.*
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token = ? AND users.enabled = 1`,
    [token],
  );
}

export function getUserInfo(userId: string): UserRow | null {
  const accountDb = getAccountDb();
  return accountDb.first<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
}

export function getUserPermission(userId: string): string {
  const accountDb = getAccountDb();
  const row = accountDb.first<{ role: string | null }>(
    `SELECT role FROM users
          WHERE users.id = ?`,
    [userId],
  );

  return row?.role ?? '';
}

export function getServerPrefs(): Record<string, string> {
  const accountDb = getAccountDb();
  const rows =
    accountDb.all<{ key: string; value: string }>(
      'SELECT key, value FROM server_prefs',
    ) || [];

  return rows.reduce<Record<string, string>>((prefs, row) => {
    prefs[row.key] = row.value;
    return prefs;
  }, {});
}

export function setServerPrefs(
  prefs: Record<string, string> | null | undefined,
): void {
  const accountDb = getAccountDb();

  if (!prefs) {
    return;
  }

  accountDb.transaction(() => {
    Object.entries(prefs).forEach(([key, value]) => {
      accountDb.mutate(
        'INSERT INTO server_prefs (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
        [key, value],
      );
    });
  });
}

export function clearExpiredSessions(): void {
  const clearThreshold = Math.floor(Date.now() / 1000) - 3600;

  const deletedSessions = getAccountDb().mutate(
    'DELETE FROM sessions WHERE expires_at <> -1 and expires_at < ?',
    [clearThreshold],
  ).changes;

  console.log(`Deleted ${deletedSessions} old sessions`);
}
