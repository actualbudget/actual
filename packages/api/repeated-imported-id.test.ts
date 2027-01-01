// Regression coverage: repeated observations of one bank transaction
// (the same imported_id delivered more than once in a single import
// call) must reconcile onto exactly one ledger entry, must not insert
// duplicates, and must preserve compatible information supplied by
// later observations — matching what the same observations produce
// when they arrive in separate calls.
//
// These tests exercise the public API (importTransactions) and read
// the resulting ledger back through getTransactions. On the unpatched
// tree the single-call cases fail: a repeated observation whose first
// occurrence matched a manually entered transaction takes part in
// matching again and consumes a second, unrelated ledger entry (or is
// inserted as a duplicate), because matching only consults committed
// database state.
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

import { vi } from 'vitest';

import * as api from './index';

// In tests we run from source; loot-core's API fs uses __dirname (for the
// built dist/). Mock the fs so path constants point at loot-core package
// root where migrations live. (Same pattern as methods.test.ts.)
vi.mock(
  '../loot-core/src/platform/server/fs/index.api',
  async importOriginal => {
    const actual = (await importOriginal()) as Record<string, unknown>;
    const pathMod = await import('path');
    const lootCoreRoot = pathMod.join(__dirname, '..', 'loot-core');
    return {
      ...actual,
      migrationsPath: pathMod.join(lootCoreRoot, 'migrations'),
      bundledDatabasePath: pathMod.join(lootCoreRoot, 'default-db.sqlite'),
      demoBudgetPath: pathMod.join(lootCoreRoot, 'demo-budget'),
    };
  },
);

declare global {
  var IS_TESTING: boolean;
}
global.IS_TESTING = true;

const DATE = '2026-12-10';
const AMOUNT = -10000; // $100 purchase (outflow)

let dataDir: string;
let budgetCounter = 0;
let acctId: string;

beforeAll(async () => {
  dataDir = await fs.mkdtemp(
    path.join(os.tmpdir(), 'repeated-imported-id-test-'),
  );
});

afterAll(async () => {
  await fs.rm(dataDir, { force: true, recursive: true });
});

beforeEach(async () => {
  budgetCounter += 1;
  const budgetName = `repeated-imported-id-${budgetCounter}`;
  const budgetPath = path.join(dataDir, budgetName);
  await fs.mkdir(budgetPath, { recursive: true });
  const template = path.join(
    __dirname,
    '../loot-core/src/mocks/files/default-budget-template',
  );
  await fs.copyFile(
    path.join(template, 'metadata.json'),
    path.join(budgetPath, 'metadata.json'),
  );
  await fs.copyFile(
    path.join(template, 'db.sqlite'),
    path.join(budgetPath, 'db.sqlite'),
  );
  await api.init({ dataDir });
  await api.loadBudget(budgetName);
  acctId = await api.createAccount(
    { name: 'Repeated imported id regression' },
    0,
  );
});

afterEach(async () => {
  await api.shutdown();
});

function bankObs(over: Record<string, unknown> = {}) {
  return {
    account: acctId,
    date: DATE,
    amount: AMOUNT,
    payee_name: 'Restaurant Alpha',
    imported_payee: 'Restaurant Alpha',
    imported_id: 'BANK-001',
    cleared: false,
    ...over,
  };
}

const alphaObs = () => bankObs();
const betaObs = () =>
  bankObs({
    payee_name: 'Restaurant Beta',
    imported_payee: 'Restaurant Beta',
    imported_id: 'BANK-002',
  });

async function addManualPair() {
  await api.addTransactions(acctId, [
    {
      date: DATE,
      amount: AMOUNT,
      payee_name: 'Restaurant Alpha',
      notes: 'Manual Alpha note',
      cleared: false,
    },
    {
      date: DATE,
      amount: AMOUNT,
      payee_name: 'Restaurant Beta',
      notes: 'Manual Beta note',
      cleared: false,
    },
  ]);
  const txns = await ledger();
  return {
    alpha: txns.find(t => t.notes === 'Manual Alpha note')!,
    beta: txns.find(t => t.notes === 'Manual Beta note')!,
  };
}

async function ledger() {
  const txns = await api.getTransactions(acctId, '2026-12-01', '2026-12-31');
  return txns.filter(t => !t.is_child);
}

function ownersOf(txns: Awaited<ReturnType<typeof ledger>>, id: string) {
  return txns.filter(t => t.imported_id === id);
}

describe('repeated imported_id within a single import call', () => {
  test('duplicate observation matching one manual entry updates that entry only', async () => {
    const { alpha } = await addManualPair();

    await api.importTransactions(acctId, [alphaObs(), alphaObs()], {
      defaultCleared: false,
    });

    const txns = await ledger();
    expect(txns).toHaveLength(2);
    // BANK-001 belongs to exactly one ledger entry: the original
    // Alpha entry, by its persistent row id.
    const owners = ownersOf(txns, 'BANK-001');
    expect(owners).toHaveLength(1);
    expect(owners[0].id).toBe(alpha.id);
  });

  test('two-manual-entry ownership is preserved', async () => {
    const { alpha, beta } = await addManualPair();

    await api.importTransactions(acctId, [alphaObs(), alphaObs()], {
      defaultCleared: false,
    });

    const txns = await ledger();
    expect(txns).toHaveLength(2);
    expect(txns.reduce((sum, t) => sum + t.amount, 0)).toBe(2 * AMOUNT);
    expect(ownersOf(txns, 'BANK-001')[0].id).toBe(alpha.id);
    // The Beta entry keeps its own row and gains no imported identity.
    const betaAfter = txns.find(t => t.id === beta.id);
    expect(betaAfter).toBeDefined();
    expect(betaAfter?.imported_id).toBeFalsy();
  });

  test('a later genuine import for the second purchase still reconciles', async () => {
    const { alpha, beta } = await addManualPair();
    await api.importTransactions(acctId, [alphaObs(), alphaObs()], {
      defaultCleared: false,
    });
    await api.importTransactions(acctId, [betaObs()], {
      defaultCleared: false,
    });

    const txns = await ledger();
    expect(txns).toHaveLength(2);
    expect(txns.reduce((sum, t) => sum + t.amount, 0)).toBe(2 * AMOUNT);
    expect(ownersOf(txns, 'BANK-001')[0].id).toBe(alpha.id);
    expect(ownersOf(txns, 'BANK-002')[0].id).toBe(beta.id);
  });

  test('the whole sequence in one call preserves both manual identities', async () => {
    const { alpha, beta } = await addManualPair();

    await api.importTransactions(acctId, [alphaObs(), alphaObs(), betaObs()], {
      defaultCleared: false,
    });

    const txns = await ledger();
    expect(txns).toHaveLength(2);
    expect(txns.reduce((sum, t) => sum + t.amount, 0)).toBe(2 * AMOUNT);
    expect(ownersOf(txns, 'BANK-001')[0].id).toBe(alpha.id);
    expect(ownersOf(txns, 'BANK-002')[0].id).toBe(beta.id);
  });

  test('the same sequence in separate calls preserves both manual identities', async () => {
    const { alpha, beta } = await addManualPair();

    await api.importTransactions(acctId, [alphaObs()], {
      defaultCleared: false,
    });
    await api.importTransactions(acctId, [alphaObs(), betaObs()], {
      defaultCleared: false,
    });

    const txns = await ledger();
    expect(txns).toHaveLength(2);
    expect(ownersOf(txns, 'BANK-001')[0].id).toBe(alpha.id);
    expect(ownersOf(txns, 'BANK-002')[0].id).toBe(beta.id);
  });

  test('compatible enrichment after insert is merged, not duplicated', async () => {
    await api.importTransactions(
      acctId,
      [
        bankObs({ notes: undefined }),
        bankObs({ notes: 'Final merchant reference', cleared: true }),
      ],
      { defaultCleared: false },
    );

    const txns = await ledger();
    expect(txns).toHaveLength(1);
    expect(txns[0].notes).toBe('Final merchant reference');
    expect(txns[0].cleared).toBe(true);
  });

  test('compatible enrichment after a manual match is merged onto the manual entry', async () => {
    await api.addTransactions(acctId, [
      {
        date: DATE,
        amount: AMOUNT,
        payee_name: 'Restaurant Alpha',
        notes: 'Manual Alpha note',
        cleared: false,
      },
    ]);
    const manual = (await ledger())[0];

    await api.importTransactions(
      acctId,
      [
        bankObs({ notes: undefined }),
        bankObs({ notes: 'Final merchant reference', cleared: true }),
      ],
      { defaultCleared: false },
    );

    const txns = await ledger();
    expect(txns).toHaveLength(1);
    expect(txns[0].id).toBe(manual.id);
    expect(ownersOf(txns, 'BANK-001')).toHaveLength(1);
    // Manual notes win; the cleared progression is preserved.
    expect(txns[0].notes).toBe('Manual Alpha note');
    expect(txns[0].cleared).toBe(true);
  });

  test('explicit force-add still inserts its own entry', async () => {
    const { alpha } = await addManualPair();

    // An ordinary observation followed by an explicit force-add of the
    // same identity: the force-add is an intentional duplicate and
    // must produce a second entry carrying the identity.
    await api.importTransactions(
      acctId,
      [alphaObs(), bankObs({ forceAddTransaction: true })],
      { defaultCleared: false },
    );

    const txns = await ledger();
    expect(txns).toHaveLength(3);
    expect(ownersOf(txns, 'BANK-001')).toHaveLength(2);
    expect(ownersOf(txns, 'BANK-001').some(t => t.id === alpha.id)).toBe(true);
  });

  test('a force-added entry is the one later observations reconcile onto', async () => {
    await api.importTransactions(
      acctId,
      [
        bankObs({ forceAddTransaction: true, notes: undefined }),
        bankObs({ notes: 'second note', cleared: true }),
      ],
      { defaultCleared: false },
    );

    const txns = await ledger();
    expect(txns).toHaveLength(1);
    expect(ownersOf(txns, 'BANK-001')).toHaveLength(1);
    expect(txns[0].notes).toBe('second note');
    expect(txns[0].cleared).toBe(true);
  });

  test('matching selection uses only the first observation of an identity', async () => {
    // Two manual entries with equal amounts and dates. The first
    // observation of BANK-001 carries sparse merchant information and
    // low-fidelity-matches the first manual entry; the second
    // observation names the other merchant specifically. Delivered in
    // separate calls, the identity ends up owned by the first entry.
    // A single call must select the same owner: later information may
    // enrich the claimed entry but must not re-run matching.
    await api.addTransactions(acctId, [
      {
        date: DATE,
        amount: AMOUNT,
        payee_name: 'Corner Cafe',
        notes: 'Manual Cafe note',
        cleared: false,
      },
      {
        date: DATE,
        amount: AMOUNT,
        payee_name: 'Restaurant Alpha',
        notes: 'Manual Alpha note',
        cleared: false,
      },
    ]);
    const before = await ledger();
    const cafe = before.find(t => t.notes === 'Manual Cafe note')!;
    const alpha = before.find(t => t.notes === 'Manual Alpha note')!;

    await api.importTransactions(
      acctId,
      [
        bankObs({ payee_name: null, imported_payee: 'MERCHANT 8842' }),
        alphaObs(),
      ],
      { defaultCleared: false },
    );

    const txns = await ledger();
    expect(txns).toHaveLength(2);
    expect(txns.reduce((sum, t) => sum + t.amount, 0)).toBe(2 * AMOUNT);
    const owners = ownersOf(txns, 'BANK-001');
    expect(owners).toHaveLength(1);
    expect(owners[0].id).toBe(cafe.id);
    const alphaAfter = txns.find(t => t.id === alpha.id);
    expect(alphaAfter?.imported_id).toBeFalsy();
  });
});

describe('repeated imported_id for a split transaction in one call', () => {
  const SPLIT_ID = 'BANK-SPLIT-001';

  function splitObs(over: Record<string, unknown> = {}) {
    return bankObs({
      imported_id: SPLIT_ID,
      subtransactions: [
        { amount: -6000, notes: 'child A' },
        { amount: -4000, notes: 'child B' },
      ],
      ...over,
    });
  }

  async function ledgerAll() {
    return api.getTransactions(acctId, '2026-12-01', '2026-12-31');
  }

  // The parent is enriched by the repeated observation (notes filled,
  // cleared set). Updating a persisted split parent propagates the
  // cleared change to its children; a split inserted and enriched
  // within a single call must end in the same state.
  test('cleared enrichment propagates to children of a split inserted in the same call', async () => {
    await api.importTransactions(
      acctId,
      [splitObs(), splitObs({ notes: 'parent note', cleared: true })],
      { defaultCleared: false },
    );

    const all = await ledgerAll();
    const parents = all.filter(t => t.imported_id === SPLIT_ID && !t.is_child);
    expect(parents).toHaveLength(1);
    const parent = parents[0];
    expect(parent.is_parent).toBe(true);
    expect(parent.notes).toBe('parent note');
    expect(parent.cleared).toBe(true);

    const children = parent.subtransactions ?? [];
    expect(children).toHaveLength(2);
    expect(children.map(c => c.amount).sort((x, y) => x - y)).toEqual([
      -6000, -4000,
    ]);
    // The assertion that distinguishes this fix: the children share
    // the parent's cleared state, as they would had the second
    // observation arrived in a later call.
    for (const child of children) {
      expect(child.cleared).toBe(true);
    }
    expect(
      children
        .map(c => c.notes)
        .sort((a, b) => (a ?? '').localeCompare(b ?? '')),
    ).toEqual(['child A', 'child B']);
  });

  test('split inserted and enriched across separate calls ends in the same state', async () => {
    await api.importTransactions(acctId, [splitObs()], {
      defaultCleared: false,
    });
    await api.importTransactions(
      acctId,
      [splitObs({ notes: 'parent note', cleared: true })],
      { defaultCleared: false },
    );

    const all = await ledgerAll();
    const parents = all.filter(t => t.imported_id === SPLIT_ID && !t.is_child);
    expect(parents).toHaveLength(1);
    const parent = parents[0];
    expect(parent.notes).toBe('parent note');
    expect(parent.cleared).toBe(true);
    const children = parent.subtransactions ?? [];
    expect(children).toHaveLength(2);
    for (const child of children) {
      expect(child.cleared).toBe(true);
    }
  });

  test('progressive enrichment of an inserted split reaches its children', async () => {
    await api.importTransactions(
      acctId,
      [
        splitObs(),
        splitObs({ notes: 'parent note' }),
        splitObs({ notes: 'parent note', cleared: true }),
      ],
      { defaultCleared: false },
    );

    const all = await ledgerAll();
    const parents = all.filter(t => t.imported_id === SPLIT_ID && !t.is_child);
    expect(parents).toHaveLength(1);
    const children = parents[0].subtransactions ?? [];
    expect(children).toHaveLength(2);
    for (const child of children) {
      expect(child.cleared).toBe(true);
      expect(child.amount).toBeLessThan(0);
    }
    expect(parents[0].notes).toBe('parent note');
  });
});
