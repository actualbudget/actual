import { v4 as uuidv4 } from 'uuid';

import * as db from '#server/db';

type Institution = string | { name?: string | null };

type BankRecord = {
  id: db.DbBank['id'];
  bank_id: db.DbBank['bank_id'] | null;
};

function getInstitutionName(institution: Institution | null | undefined) {
  if (typeof institution === 'string') {
    return institution;
  }
  return institution?.name ?? null;
}

/**
 * Finds the bank record for a bank-sync connection, creating one if needed.
 *
 * The provider identifier alone is not enough to tell connections apart: some
 * providers (SimpleFIN in particular) report the institution's domain as that
 * identifier. Two separate logins at the same bank would then share a single
 * bank record, and accounts linked through the second connection would be
 * displayed under the first connection's name. Matching on the institution
 * name as well keeps those connections apart, while still reusing the record
 * when the same connection is linked again.
 */
export async function findOrCreateBank(
  institution: Institution | null | undefined,
  bankId: db.DbBank['bank_id'] | undefined,
): Promise<BankRecord> {
  const name = getInstitutionName(institution);
  const bankIdValue = bankId ?? null;

  // `IS` instead of `=` so records with a null name or bank_id (providers
  // that don't report an institution or identifier) still match.
  const bank = await db.first<BankRecord>(
    'SELECT id, bank_id FROM banks WHERE bank_id IS ? AND name IS ?',
    [bankIdValue, name],
  );

  if (bank) {
    return bank;
  }

  const bankData = {
    id: uuidv4(),
    bank_id: bankIdValue,
    name,
  };

  await db.insertWithUUID('banks', bankData);

  return bankData;
}
