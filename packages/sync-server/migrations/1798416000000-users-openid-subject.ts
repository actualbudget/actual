import { getAccountDb } from '../src/account-db';

export async function up() {
  const accountDb = getAccountDb();
  accountDb.transaction(() =>
    accountDb.exec(`
      ALTER TABLE users ADD COLUMN openid_provider TEXT;
      ALTER TABLE users ADD COLUMN openid_subject TEXT;
      CREATE UNIQUE INDEX idx_users_openid_identity
        ON users (openid_provider, openid_subject);
    `),
  );
}

export async function down() {
  const accountDb = getAccountDb();
  accountDb.transaction(() =>
    accountDb.exec(`
      DROP INDEX idx_users_openid_identity;
      ALTER TABLE users DROP COLUMN openid_subject;
      ALTER TABLE users DROP COLUMN openid_provider;
    `),
  );
}
