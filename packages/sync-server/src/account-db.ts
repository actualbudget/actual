import { join, resolve } from 'node:path';

import type { Request } from 'express';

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

type AuthRow = {
  method: string;
  display_name: string;
  extra_data: string | null;
  active: number;
};

type UserRow = {
  id: string;
  user_name: string;
  display_name: string | null;
  role: string;
  enabled: number;
  owner: number;
};

type SessionRow = {
  token: string;
  expires_at: number;
  user_id: string;
  auth_method: string | null;
};

type ServerPrefs = Record<string, string>;

type LoginSettings =
  | { password?: unknown }
  | { password?: unknown; openId: ConfigParameter };

type ErrorResponse = { error: string };

// Most callers do not say what their rows look like yet, so rows default to
// `any` here instead of the `unknown` of WrappedDatabase.
/* oxlint-disable typescript/no-explicit-any */
type AccountDatabase = {
  all<Row = any>(sql: string, params?: (string | number)[]): Row[];
  first<Row = any>(sql: string, params?: (string | number)[]): Row | null;
} & WrappedDatabase;
/* oxlint-enable typescript/no-explicit-any */

let _accountDb: AccountDatabase | undefined;

export function getAccountDb(): AccountDatabase {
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

export function listLoginMethods() {
  const accountDb = getAccountDb();
  const rows = accountDb.all<
    Pick<AuthRow, 'method' | 'display_name' | 'active'>
  >('SELECT method, display_name, active FROM auth');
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
  const { method } =
    accountDb.first<Pick<AuthRow, 'method'>>(
      'SELECT method FROM auth WHERE active = 1',
    ) || {};
  return method;
}

// Enforcement only applies once OpenID is the active method, so a server that
// has not been moved to OpenID cannot lock itself out.
export function isOpenIdEnforced(): boolean {
  return config.get('enforceOpenId') && getActiveLoginMethod() === 'openid';
}

/*
 * Get the Login Method in the following order
 * req (the frontend can say which method in the case it wants to resort to forcing password auth)
 * config options
 * fall back to using password
 */
export function getLoginMethod(req?: Pick<Request, 'body'>): string {
  if (
    typeof req !== 'undefined' &&
    (req.body || { loginMethod: null }).loginMethod &&
    config.get('allowedLoginMethods').includes(req.body.loginMethod)
  ) {
    const accountDb = getAccountDb();
    const row = accountDb.first('SELECT method FROM auth WHERE method = ?', [
      req.body.loginMethod,
    ]);
    if (row) return req.body.loginMethod;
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
  loginSettings: LoginSettings | undefined,
  forced = false,
): Promise<PasswordResponse> {
  if (!loginSettings) {
    return { error: 'invalid-login-settings' };
  }
  const passEnabled = 'password' in loginSettings;
  const openIdEnabled = 'openId' in loginSettings;

  const accountDb = getAccountDb();

  let password: string | undefined;
  let passwordHash: string | undefined;
  if (passEnabled) {
    if (!isValidPassword(loginSettings.password)) {
      return { error: 'invalid-password' };
    }
    password = loginSettings.password;
    passwordHash = await hashPassword(password);
  }

  accountDb.mutate('BEGIN TRANSACTION');
  try {
    const { countOfOwner } = accountDb.first<{ countOfOwner: number }>(
      `SELECT count(*) as countOfOwner
   FROM users
   WHERE users.user_name <> '' and users.owner = 1`,
    ) || { countOfOwner: 0 };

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

    if (passwordHash !== undefined) {
      setPasswordHash(passwordHash);
    }

    if (openIdEnabled && forced) {
      const { error } = await bootstrapOpenId(loginSettings.openId);
      if (error) {
        accountDb.mutate('ROLLBACK');
        return { error };
      }
    }

    accountDb.mutate('COMMIT');
    return password !== undefined ? await loginWithPassword(password) : {};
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
  loginSettings: { openId?: ConfigParameter } | undefined,
): Promise<ErrorResponse | undefined> {
  if (!loginSettings || !loginSettings.openId) {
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
  loginSettings: { password?: string } | undefined,
): Promise<ErrorResponse | undefined> {
  if (!loginSettings || !loginSettings.password) {
    return { error: 'invalid-login-settings' };
  }

  const accountDb = getAccountDb();
  const { extra_data: passwordHash } =
    accountDb.first<Pick<AuthRow, 'extra_data'>>(
      'SELECT extra_data FROM auth WHERE method = ?',
      ['password'],
    ) || {};

  if (!passwordHash) {
    return { error: 'invalid-password' };
  }

  if (!loginSettings?.password) {
    return { error: 'invalid-password' };
  }

  const confirmed = await verifyPassword(loginSettings.password, passwordHash);

  if (!confirmed) {
    return { error: 'invalid-password' };
  }

  const { error } = await bootstrapPassword(loginSettings.password);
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
  const { role } = accountDb.first<Pick<UserRow, 'role'>>(
    `SELECT role FROM users
          WHERE users.id = ?`,
    [userId],
  ) || { role: '' };

  return role;
}

export function getServerPrefs(): ServerPrefs {
  const accountDb = getAccountDb();
  const rows =
    accountDb.all<{ key: string; value: string }>(
      'SELECT key, value FROM server_prefs',
    ) || [];

  return rows.reduce<ServerPrefs>((prefs, row) => {
    prefs[row.key] = row.value;
    return prefs;
  }, {});
}

export function setServerPrefs(prefs: ServerPrefs | undefined): void {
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
