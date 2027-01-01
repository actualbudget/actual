import { getAccountDb, isAdmin } from '#account-db';

export function getUserByUsername(userName: string) {
  if (!userName || typeof userName !== 'string') {
    return null;
  }
  const { id } =
    getAccountDb().first('SELECT id FROM users WHERE user_name = ?', [
      userName,
    ]) || {};
  return id || null;
}

export function getUserById(userId: string) {
  if (!userId) {
    return null;
  }
  const { id } =
    getAccountDb().first('SELECT * FROM users WHERE id = ?', [userId]) || {};
  return id || null;
}

export function getFileById(fileId: string) {
  if (!fileId) {
    return null;
  }
  const { id } =
    getAccountDb().first('SELECT * FROM files WHERE files.id = ?', [fileId]) ||
    {};
  return id || null;
}

export function validateRole(roleId: string) {
  const possibleRoles = ['BASIC', 'ADMIN'];
  return possibleRoles.some(a => a === roleId);
}

export function getOwnerCount(): number {
  const { ownerCount } = getAccountDb().first(
    `SELECT count(*) as ownerCount FROM users WHERE users.user_name <> '' and users.owner = 1`,
  ) || { ownerCount: 0 };
  return ownerCount;
}

// Prefer the owner created by the first OpenID login. Until there is one (for
// example when an admin added the users before anyone logged in through
// OpenID), fall back to the owner that the multi-user migration created for
// password login, which has an empty user name.
export function getOwnerId() {
  const { id } =
    getAccountDb().first(
      `SELECT users.id FROM users WHERE users.owner = 1 ORDER BY users.user_name = '' LIMIT 1`,
    ) || {};
  return id;
}

export function getAllUsers() {
  return getAccountDb().all(
    `SELECT users.id, user_name as userName, display_name as displayName, enabled, ifnull(owner,0) as owner, role
     FROM users
     WHERE users.user_name <> ''`,
  );
}

export function insertUser(
  userId: string,
  userName: string,
  displayName: string | null,
  enabled: number,
  role: string,
) {
  getAccountDb().mutate(
    'INSERT INTO users (id, user_name, display_name, enabled, owner, role) VALUES (?, ?, ?, ?, 0, ?)',
    [userId, userName, displayName, enabled, role],
  );
}

export function updateUserWithRole(
  userId: string,
  userName: string,
  displayName: string | null,
  enabled: number,
  roleId: string,
) {
  getAccountDb().transaction(() => {
    getAccountDb().mutate(
      'UPDATE users SET user_name = ?, display_name = ?, enabled = ?, role = ? WHERE id = ?',
      [userName, displayName, enabled, roleId, userId],
    );
    revokeApiKeysWithoutBudgetAccess();
    if (!enabled) {
      getAccountDb().mutate('DELETE FROM sessions WHERE user_id = ?', [userId]);
    }
  });
}

export function deleteUser(userId: string) {
  return getAccountDb().transaction(() => {
    const { changes } = getAccountDb().mutate(
      'DELETE FROM users WHERE id = ? and owner = 0',
      [userId],
    );
    if (changes > 0) {
      getAccountDb().mutate('DELETE FROM sessions WHERE user_id = ?', [userId]);
    }
    return changes;
  });
}
export function deleteUserAccess(userId: string) {
  try {
    return getAccountDb().mutate('DELETE FROM user_access WHERE user_id = ?', [
      userId,
    ]).changes;
  } catch (error) {
    throw new Error(`Failed to delete user access: ${getErrorMessage(error)}`, {
      cause: error,
    });
  }
}

export function transferAllFilesFromUser(ownerId: string, oldUserId: string) {
  if (!ownerId || !oldUserId) {
    throw new Error('Invalid user IDs');
  }
  try {
    getAccountDb().transaction(() => {
      const ownerExists = getUserById(ownerId);
      if (!ownerExists) {
        throw new Error('New owner not found');
      }
      getAccountDb().mutate('UPDATE files set owner = ? WHERE owner = ?', [
        ownerId,
        oldUserId,
      ]);
    });
  } catch (error) {
    throw new Error(`Failed to transfer files: ${getErrorMessage(error)}`, {
      cause: error,
    });
  }
}

export function updateFileOwner(ownerId: string, fileId: string) {
  if (!ownerId || !fileId) {
    throw new Error('Invalid parameters');
  }
  try {
    getAccountDb().transaction(() => {
      const result = getAccountDb().mutate(
        'UPDATE files set owner = ? WHERE id = ?',
        [ownerId, fileId],
      );
      if (result.changes === 0) {
        throw new Error('File not found');
      }
      revokeApiKeysWithoutBudgetAccess();
    });
  } catch (error) {
    throw new Error(`Failed to update file owner: ${getErrorMessage(error)}`, {
      cause: error,
    });
  }
}

export function getUserAccess(
  fileId: string,
  userId: string,
  isAdmin: boolean,
) {
  return getAccountDb().all(
    `SELECT users.id as userId, user_name as userName, files.owner, display_name as displayName
     FROM users
     JOIN user_access ON user_access.user_id = users.id
     JOIN files ON files.id = user_access.file_id
     WHERE files.id = ? and (files.owner = ? OR 1 = ?)`,
    [fileId, userId, isAdmin ? 1 : 0],
  );
}

export function canAccessActiveFile(fileId: string, userId: string): boolean {
  const file = getAccountDb().first(
    'SELECT id FROM files WHERE id = ? AND deleted = 0',
    [fileId],
  );
  return !!file && (isAdmin(userId) || countUserAccess(fileId, userId) > 0);
}

export function revokeApiKeysWithoutBudgetAccess() {
  const db = getAccountDb();
  const keys: { id: string; user_id: string }[] = db.all(
    'SELECT id, user_id FROM api_keys',
  );
  for (const key of keys) {
    const budgets: { file_id: string }[] = db.all(
      'SELECT file_id FROM api_key_budgets WHERE key_id = ?',
      [key.id],
    );
    if (
      !budgets.some(budget => canAccessActiveFile(budget.file_id, key.user_id))
    ) {
      db.mutate('DELETE FROM api_keys WHERE id = ?', [key.id]);
    }
  }
}

export function countUserAccess(fileId: string, userId: string) {
  const { accessCount } =
    getAccountDb().first(
      `SELECT COUNT(*) as accessCount
       FROM files
       WHERE files.id = ? AND (files.owner = ? OR EXISTS (
         SELECT 1 FROM user_access
         WHERE user_access.user_id = ? AND user_access.file_id = ?)
       )`,
      [fileId, userId, userId, fileId],
    ) || {};

  return accessCount || 0;
}

export function checkFilePermission(fileId: string, userId: string) {
  return (
    getAccountDb().first(
      `SELECT 1 as granted
       FROM files
       WHERE files.id = ? and (files.owner = ?)`,
      [fileId, userId],
    ) || { granted: 0 }
  );
}

export function addUserAccess(userId: string, fileId: string) {
  if (!userId || !fileId) {
    throw new Error('Invalid parameters');
  }
  try {
    const userExists = getUserById(userId);
    const fileExists = getFileById(fileId);
    if (!userExists || !fileExists) {
      throw new Error('User or file not found');
    }
    getAccountDb().mutate(
      'INSERT INTO user_access (user_id, file_id) VALUES (?, ?)',
      [userId, fileId],
    );
  } catch (error) {
    if (getErrorMessage(error).includes('UNIQUE constraint')) {
      throw new Error('Access already exists', { cause: error });
    }
    throw new Error(`Failed to add user access: ${getErrorMessage(error)}`, {
      cause: error,
    });
  }
}

export function deleteUserAccessByFileId(userIds: string[], fileId: string) {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw new Error('The provided userIds must be a non-empty array.');
  }

  const CHUNK_SIZE = 999;
  let totalChanges = 0;

  try {
    getAccountDb().transaction(() => {
      for (let i = 0; i < userIds.length; i += CHUNK_SIZE) {
        const chunk = userIds.slice(i, i + CHUNK_SIZE);
        const placeholders = chunk.map(() => '?').join(',');

        const sql = `DELETE FROM user_access WHERE user_id IN (${placeholders}) AND file_id = ?`;

        const result = getAccountDb().mutate(sql, [...chunk, fileId]);
        totalChanges += result.changes;
      }
      revokeApiKeysWithoutBudgetAccess();
    });
  } catch (error) {
    throw new Error(`Failed to delete user access: ${getErrorMessage(error)}`, {
      cause: error,
    });
  }

  return totalChanges;
}

export function getAllUserAccess(fileId: string) {
  //This can't be used here until we can create user invite links:
  //const isLoginMode = config.get('userCreationMode') === 'login';
  const isLoginMode = false;
  const joinType = isLoginMode ? 'JOIN' : 'LEFT JOIN';

  return getAccountDb().all(
    `
      SELECT
        users.id as userId,
        user_name     as userName,
        display_name  as displayName,
        CASE WHEN user_access.file_id IS NULL THEN 0 ELSE 1 END as haveAccess,
        CASE WHEN files.id IS NULL THEN 0 ELSE 1 END as owner
      FROM users
      ${joinType} user_access ON user_access.file_id = ? AND user_access.user_id = users.id
      ${joinType} files       ON files.id = ? AND files.owner = users.id
      WHERE users.enabled = 1
        AND users.user_name <> ''
    `,
    [fileId, fileId],
  );
}

export function getOpenIDConfig() {
  return (
    getAccountDb().first(`SELECT * FROM auth WHERE method = ?`, ['openid']) ||
    null
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
