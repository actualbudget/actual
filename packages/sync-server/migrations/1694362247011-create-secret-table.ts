import { getAccountDb } from '../src/account-db';

export const up = async function () {
  getAccountDb().exec(`
    CREATE TABLE IF NOT EXISTS secrets (
      name TEXT PRIMARY KEY,
      value BLOB
    );
  `);
};

export const down = async function () {
  getAccountDb().exec(`
    DROP TABLE secrets;
  `);
};
