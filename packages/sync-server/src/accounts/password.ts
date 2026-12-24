import * as argon2 from 'argon2';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';

import { clearExpiredSessions, getAccountDb } from '#account-db';
import { config } from '#load-config';
import { TOKEN_EXPIRATION_NEVER } from '#util/validate-user';

export type PasswordResponse = {
  token?: string;
  error?: string;
};
type ErrorResponse = Pick<PasswordResponse, 'error'>;

// https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 47104,
  timeCost: 1,
  parallelism: 1,
} satisfies argon2.HashOptions;

export function isValidPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length > 0;
}

export function hashPassword(password: unknown): Promise<string> {
  if (!isValidPassword(password)) {
    throw new TypeError('invalid-password');
  }
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  password: unknown,
  hash: unknown,
): Promise<boolean> {
  if (!isValidPassword(password) || typeof hash !== 'string') return false;

  if (hash.startsWith('$argon2')) {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

function isLegacyHash(hash: unknown): boolean {
  return typeof hash === 'string' && !hash.startsWith('$argon2');
}

// Whether the stored password still uses the legacy hashing algorithm. It is
// replaced the next time the password is used to log in.
export function passwordNeedsRehash(): boolean {
  const auth = getAccountDb().first<{ extra_data: string | null }>(
    "SELECT extra_data FROM auth WHERE method = 'password'",
  );
  return isLegacyHash(auth?.extra_data);
}

export function setPasswordHash(hashed: string) {
  const accountDb = getAccountDb();
  accountDb.transaction(() => {
    accountDb.mutate('DELETE FROM auth WHERE method = ?', ['password']);
    accountDb.mutate('UPDATE auth SET active = 0');
    accountDb.mutate(
      "INSERT INTO auth (method, display_name, extra_data, active) VALUES ('password', 'Password', ?, 1)",
      [hashed],
    );
  });
}

export async function bootstrapPassword(
  password: string,
): Promise<ErrorResponse> {
  if (!isValidPassword(password)) {
    return { error: 'invalid-password' };
  }

  const hashed = await hashPassword(password);
  setPasswordHash(hashed);

  return {};
}

export async function loginWithPassword(
  password: string,
): Promise<PasswordResponse> {
  if (!isValidPassword(password)) {
    return { error: 'invalid-password' };
  }

  const accountDb = getAccountDb();
  const { extra_data: passwordHash } =
    accountDb.first<{ extra_data: string | null }>(
      'SELECT extra_data FROM auth WHERE method = ?',
      ['password'],
    ) || {};

  if (!passwordHash) {
    return { error: 'invalid-password' };
  }

  const confirmed = await verifyPassword(password, passwordHash);

  if (!confirmed) {
    return { error: 'invalid-password' };
  }

  const rehashed = isLegacyHash(passwordHash)
    ? await hashPassword(password)
    : null;

  return accountDb.transaction(() => {
    // Password verification yields to other requests. A reset must also
    // invalidate logins that were still verifying the previous password.
    const currentAuth = accountDb.first<{ extra_data: string | null }>(
      "SELECT extra_data FROM auth WHERE method = 'password'",
    );
    if (currentAuth?.extra_data !== passwordHash) {
      return { error: 'invalid-password' };
    }
    if (rehashed) {
      accountDb.mutate(
        "UPDATE auth SET extra_data = ? WHERE method = 'password'",
        [rehashed],
      );
    }

    const { totalOfUsers } = accountDb.first<{ totalOfUsers: number }>(
      'SELECT count(*) as totalOfUsers FROM users',
    ) ?? { totalOfUsers: 0 };
    let userId = null;
    if (totalOfUsers === 0) {
      userId = uuidv4();
      accountDb.mutate(
        'INSERT INTO users (id, user_name, display_name, enabled, owner, role) VALUES (?, ?, ?, 1, 1, ?)',
        [userId, '', '', 'ADMIN'],
      );
    } else {
      const { id: userIdFromDb } = accountDb.first<{ id: string }>(
        'SELECT id FROM users WHERE user_name = ?',
        [''],
      ) ?? { id: undefined };

      userId = userIdFromDb;

      if (!userId) {
        return { error: 'user-not-found' };
      }
    }

    let expiration = TOKEN_EXPIRATION_NEVER;
    const tokenExpiration = config.get('token_expiration');
    if (
      tokenExpiration !== 'never' &&
      tokenExpiration !== 'openid-provider' &&
      typeof tokenExpiration === 'number'
    ) {
      expiration = Math.floor(Date.now() / 1000) + tokenExpiration * 60;
    }
    const token = uuidv4();
    accountDb.mutate(
      'INSERT INTO sessions (token, expires_at, user_id, auth_method) VALUES (?, ?, ?, ?)',
      [token, expiration, userId, 'password'],
    );
    clearExpiredSessions();
    return { token };
  });
}

export async function changePassword(
  newPassword: string,
  currentPassword?: string,
): Promise<ErrorResponse> {
  const accountDb = getAccountDb();

  if (!isValidPassword(newPassword)) {
    return { error: 'invalid-password' };
  }

  const auth = accountDb.first<{ extra_data: string | null }>(
    "SELECT extra_data FROM auth WHERE method = 'password'",
  );
  if (!auth) {
    return { error: 'no-password-method' };
  }
  if (
    currentPassword !== undefined &&
    !(await verifyPassword(currentPassword, auth.extra_data))
  ) {
    return { error: 'invalid-current-password' };
  }
  const hashed = await hashPassword(newPassword);
  return accountDb.transaction(() => {
    if (
      currentPassword !== undefined &&
      accountDb.first<{ extra_data: string | null }>(
        "SELECT extra_data FROM auth WHERE method = 'password'",
      )?.extra_data !== auth.extra_data
    ) {
      return { error: 'invalid-current-password' };
    }
    const result = accountDb.mutate(
      "UPDATE auth SET extra_data = ? WHERE method = 'password'",
      [hashed],
    );
    if (result.changes === 0) {
      return { error: 'no-password-method' };
    }
    accountDb.mutate("DELETE FROM sessions WHERE auth_method = 'password'");
    accountDb.mutate(
      "DELETE FROM api_keys WHERE user_id IN (SELECT id FROM users WHERE user_name = '')",
    );
    return {};
  });
}

export async function checkPassword(password: string): Promise<boolean> {
  if (!isValidPassword(password)) {
    return false;
  }

  const accountDb = getAccountDb();
  const { extra_data: passwordHash } =
    accountDb.first<{ extra_data: string | null }>(
      'SELECT extra_data FROM auth WHERE method = ?',
      ['password'],
    ) || {};

  if (!passwordHash) {
    return false;
  }

  return await verifyPassword(password, passwordHash);
}
