import { getAccountDb } from '../src/account-db';

export async function up() {
  getAccountDb().exec(`
    ALTER TABLE users ADD COLUMN openid_subject TEXT;
    CREATE UNIQUE INDEX idx_users_openid_subject ON users (openid_subject);
  `);
}

export async function down() {
  getAccountDb().exec(`
    DROP INDEX idx_users_openid_subject;
    ALTER TABLE users DROP COLUMN openid_subject;
  `);
}
