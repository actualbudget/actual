// @ts-strict-ignore
import * as d from 'date-fns';

import { reconcileTransactions } from '#server/accounts/sync';
import * as db from '#server/db';
import * as prefs from '#server/prefs';
import { amountToInteger } from '#shared/util';

import { parseFile } from './parse-file';

beforeEach(global.emptyDatabase());

// libofx spits out errors that contain the entire
// source code of the file in the stack which makes
// it hard to test.
const old = console.warn;
beforeAll(() => {
  console.warn = vi.fn();
});
afterAll(() => {
  console.warn = old;
});

type Transaction = {
  id: string;
  amount: number;
  date: string;
  payee_name: string;
  imported_payee: string;
  notes: string | null;
  category?: string | null;
};

async function getTransactions(accountId: string): Promise<Transaction[]> {
  return db.runQuery(
    'SELECT * FROM transactions WHERE acct = ?',
    [accountId],
    true,
  );
}

async function importFileWithRealTime(
  accountId,
  filepath,
  dateFormat?: string,
  options?: { importNotes: boolean },
) {
  // Emscripten requires a real Date.now!
  global.restoreDateNow();
  const { errors, transactions: originalTransactions } = await parseFile(
    filepath,
    options,
  );
  global.restoreFakeDateNow();

  let transactions = originalTransactions;
  if (transactions) {
    // oxlint-disable-next-line typescript/no-explicit-any
    transactions = (transactions as any[]).map(trans => ({
      ...trans,
      amount: amountToInteger(trans.amount),
      date: dateFormat
        ? d.format(d.parse(trans.date, dateFormat, new Date()), 'yyyy-MM-dd')
        : trans.date,
    }));
  }
  if (errors.length > 0) {
    return { errors, added: [] };
  }

  const { added } = await reconcileTransactions(accountId, transactions);
  return { errors, added };
}

describe('File import', () => {
  test('qif import works', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });
    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/data.qif',
      'MM/dd/yy',
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  });

  test('qif import preserves categories', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/qif-category.qif',
    );

    expect(errors.length).toBe(0);
    expect(transactions).toMatchObject([
      { payee_name: 'Outlet', category: 'Shopping' },
      { payee_name: 'GroceriesYou', category: 'Groceries' },
    ]);
  });

  test('ofx import works', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/data.ofx',
      null,
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  }, 45000);

  test('ofx import works (credit card)', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/credit-card.ofx',
      null,
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  }, 45000);

  test('qfx import works', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/data.qfx',
      null,
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  }, 45000);

  test('import notes are respected when importing', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    // Test with importNotes enabled
    const { errors: errorsWithNotes } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/data.ofx',
      null,
      { importNotes: true },
    );
    expect(errorsWithNotes.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot(
      'transactions with notes',
    );

    // Clear transactions
    db.runQuery('DELETE FROM transactions WHERE acct = ?', ['one']);

    // Test with importNotes disabled
    const { errors: errorsWithoutNotes } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/data.ofx',
      null,
      { importNotes: false },
    );
    expect(errorsWithoutNotes.length).toBe(0);
    const transactionsWithoutNotes = await getTransactions('one');
    expect(transactionsWithoutNotes.every(t => t.notes === null)).toBe(true);
  }, 45000);

  test('matches extensions correctly (case-insensitive, etc)', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    let res = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/best.data-ever$.QFX',
    );
    expect(res.errors.length).toBe(0);

    res = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/big.data.QiF',
      'MM/dd/yy',
    );
    expect(res.errors.length).toBe(0);

    res = await importFileWithRealTime('one', 'foo.txt');
    expect(res.errors.length).toBe(1);
    expect(res.errors[0].message).toBe('Invalid file type');
  }, 45000);

  test('handles non-ASCII characters', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/8859-1.qfx',
      'yyyy-MM-dd',
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  });

  test('handles windows-1252 charset', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/1252.qfx',
      'yyyy-MM-dd',
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  });

  test('handles UTF-8 encoding', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/utf-8.qfx',
      'yyyy-MM-dd',
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  });

  test('handles html escaped plaintext', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/html-vals.qfx',
      'yyyy-MM-dd',
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  });

  test('CAMT.053 import works', async () => {
    await prefs.loadPrefs();
    await db.insertAccount({ id: 'one', name: 'one' });

    const { errors } = await importFileWithRealTime(
      'one',
      __dirname + '/../../../mocks/files/camt/camt.053.xml',
      null,
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(await getTransactions('one')).toMatchSnapshot();
  });

  test('ofx import reads comma decimal amounts', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/data-comma-decimal.ofx',
    );

    expect(errors.length).toBe(0);
    expect(transactions).toMatchObject([{ amount: -19.78 }, { amount: 150 }]);
  });

  test('csv import works (utf-16le bank export)', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/utf-16le.csv',
      { hasHeaderRow: true },
    );

    expect(errors.length).toBe(0);
    expect(transactions).toHaveLength(2);
    expect(transactions[0]).toMatchObject({
      'Könyvelés dátuma': '2025.12.04',
      Összeg: '100',
      Devizanem: 'HUF',
    });
  });

  test('csv import works (utf-16be)', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/utf-16be.csv',
      { hasHeaderRow: true },
    );

    expect(errors.length).toBe(0);
    expect(transactions).toHaveLength(2);
    expect(transactions[0]).toMatchObject({
      'Könyvelés dátuma': '2025.12.04',
      Összeg: '100',
      Devizanem: 'HUF',
    });
  });

  test('csv import works (utf-8 with bom)', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/utf-8-bom.csv',
      { hasHeaderRow: true },
    );

    expect(errors.length).toBe(0);
    expect(transactions).toHaveLength(2);
    expect(transactions[0]).toMatchObject({
      'Könyvelés dátuma': '2025.12.04',
      Összeg: '100',
      Devizanem: 'HUF',
    });
  });

  test('csv import skips start lines on utf-16le files', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/utf-16le.csv',
      { hasHeaderRow: false, skipStartLines: 1 },
    );

    expect(errors.length).toBe(0);
    expect(transactions).toHaveLength(2);
    const rows = transactions as string[][];
    expect(rows[0][0]).toBe('tariff package name');
  });

  test('csv import respects manual encoding override', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/windows-1252.csv',
      { hasHeaderRow: true, encoding: 'windows-1252' },
    );

    expect(errors.length).toBe(0);
    expect(transactions).toHaveLength(2);
    expect(transactions[0]).toMatchObject({
      Date: '2025.12.04',
      Payee: 'Café Rémy',
      Amount: '100.25',
    });
    expect(transactions[1]).toMatchObject({
      Date: '2025.12.05',
      Payee: 'Boulangerie Müller',
      Amount: '-42.10',
    });
  });

  test('csv import accepts iso-8859-1 as a windows-1252 alias', async () => {
    // TextDecoder resolves the iso-8859-1 label to windows-1252 per the
    // WHATWG encoding spec. The € byte (0x80) proves it: windows-1252 decodes
    // it as €, while a true ISO-8859-1 decoder would yield a C1 control char.
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/windows-1252-euro.csv',
      { hasHeaderRow: true, encoding: 'iso-8859-1' },
    );

    expect(errors.length).toBe(0);
    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({
      Date: '2025.12.04',
      Payee: 'Café €Rémy',
      Amount: '100.25',
    });
  });

  test('csv import treats explicit auto encoding as detection', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/utf-16le.csv',
      { hasHeaderRow: true, encoding: 'auto' },
    );

    expect(errors.length).toBe(0);
    expect(transactions).toHaveLength(2);
    expect(transactions[0]).toMatchObject({
      'Könyvelés dátuma': '2025.12.04',
      Összeg: '100',
      Devizanem: 'HUF',
    });
  });

  test('xlsx import reads the first sheet like a csv file', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/data.xlsx',
      { hasHeaderRow: true, delimiter: ';' },
    );

    expect(errors.length).toBe(0);
    expect(transactions).toEqual([
      {
        Date: '2026-01-05',
        Payee: 'Fast Internet',
        Notes: 'Monthly bill',
        Amount: '-29.99',
      },
      {
        Date: '2026-01-07',
        Payee: 'Kovács, Éva',
        Notes: 'Lunch',
        Amount: '-12.5',
      },
      {
        Date: '2026-01-12',
        Payee: 'Employer Inc',
        Notes: 'Salary',
        Amount: '2500',
      },
      { Date: '2026-01-15', Payee: 'Coffee Shop', Notes: '', Amount: '-0.3' },
    ]);
  });

  test('xlsx import skips worksheet rows, not lines of text', async () => {
    const filepath = __dirname + '/../../../mocks/files/multi-line-cells.xlsx';
    const options = { hasHeaderRow: true, skipStartLines: 1, skipEndLines: 1 };

    const { errors, transactions } = await parseFile(filepath, options);
    expect(errors).toEqual([]);
    expect(transactions).toEqual([
      { Date: '2026-01-05', Payee: 'Coffee Shop', Amount: '-3.5' },
    ]);

    const tooMany = await parseFile(filepath, { ...options, skipEndLines: 3 });
    expect(tooMany.transactions).toEqual([]);
    expect(tooMany.errors[0].message).toContain('Cannot skip more lines');
  });

  test('xlsx import rejects a file that is not a workbook', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/not-a-workbook.xlsx',
      {},
    );

    expect(errors.length).toBe(1);
    expect(transactions).toHaveLength(0);
    expect(errors[0].message).toContain('Failed parsing');
  });

  test('csv import rejects an invalid encoding', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/utf-8-bom.csv',
      { hasHeaderRow: true, encoding: 'not-an-encoding' },
    );

    expect(errors.length).toBe(1);
    expect(transactions).toHaveLength(0);
    expect(errors[0].message).toContain('Failed parsing');
  });

  test('CAMT import respects ISO-8859-1 encoding', async () => {
    const { errors, transactions } = await parseFile(
      __dirname + '/../../../mocks/files/camt/camt.latin1.xml',
      { importNotes: true },
    );
    expect(errors.length).toBe(0);
    expect(transactions).toMatchObject([
      { notes: 'M-Überschusssparen' },
      {
        payee_name: 'Grüße aus München',
        notes: 'Restaurant Schrödingers Katze und Café Ünique',
      },
    ]);
  });
});

describe('Account hint', () => {
  const files = __dirname + '/../../../mocks/files/';

  test('ofx bank statement uses bank id and account id', async () => {
    const { accountHint } = await parseFile(files + 'data.ofx');
    expect(accountHint).toEqual({
      source: 'ofx',
      id: '012345678:123456789123',
    });
  });

  test('ofx credit card statement uses account id', async () => {
    const { accountHint } = await parseFile(files + 'credit-card.ofx');
    expect(accountHint).toEqual({
      source: 'ofx',
      id: ':7DC6A2FD-2124-457A-A14',
    });
  });

  test('camt statement uses iban', async () => {
    const { accountHint } = await parseFile(files + 'camt/camt.053.xml');
    expect(accountHint).toEqual({
      source: 'camt',
      id: 'DE14740618130000033626',
    });
  });

  test('qif with an account header uses the account name', async () => {
    const { accountHint, transactions, errors } = await parseFile(
      files + 'qif-account.qif',
    );
    expect(errors).toEqual([]);
    expect(transactions).toHaveLength(1);
    expect(accountHint).toEqual({ source: 'qif', id: 'CHECKINGMAIN' });
  });

  test('qif without an account header has no hint', async () => {
    const { accountHint } = await parseFile(files + 'data.qif');
    expect(accountHint).toBeNull();
  });

  test('csv has no hint', async () => {
    const { accountHint } = await parseFile(files + 'utf-8-bom.csv');
    expect(accountHint).toBeUndefined();
  });
});
