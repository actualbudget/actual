// Runs a list of steps against one build of `@actual-app/api` and prints the
// results. It runs in its own process, because two versions of the API cannot
// share one, and it is plain JavaScript that sticks to API methods every
// supported release has, because the oldest release has to run it unchanged.
import { createRequire } from 'node:module';

const RESULT_MARKER = '__ACTUAL_COMPAT_RESULT__';

const MONTH = '2026-01';
const ALL_TIME = ['2000-01-01', '2100-01-01'];

const { apiPath, dataDir, serverURL, password, steps } = JSON.parse(
  process.argv[2],
);

const api = createRequire(import.meta.url)(apiPath);

function pick(object, fields) {
  return Object.fromEntries(
    fields.map(field => [field, object[field] ?? null]),
  );
}

function byId(a, b) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

async function getAccountByName(name) {
  const account = (await api.getAccounts()).find(a => a.name === name);
  if (!account) {
    throw new Error(`Account "${name}" not found`);
  }
  return account;
}

async function getCategoryByName(name) {
  const category = (await api.getCategories()).find(c => c.name === name);
  if (!category) {
    throw new Error(`Category "${name}" not found`);
  }
  return category;
}

async function findBudget(name) {
  return (await api.getBudgets()).find(budget => budget.name === name);
}

// Creates a budget and uploads it to the server
async function seed({ budgetName }) {
  await api.runImport(budgetName, async () => {
    const checking = await api.createAccount({ name: 'Checking' }, 100000);
    await api.createAccount({ name: 'Savings', offbudget: true }, 500000);

    const groupId = await api.createCategoryGroup({ name: 'Bills' });
    const rent = await api.createCategory({ name: 'Rent', group_id: groupId });
    const power = await api.createCategory({
      name: 'Power',
      group_id: groupId,
    });

    await api.addTransactions(checking, [
      {
        date: `${MONTH}-05`,
        amount: -80000,
        payee_name: 'Landlord',
        category: rent,
        notes: 'seed-rent',
        cleared: true,
      },
      {
        date: `${MONTH}-10`,
        amount: -12000,
        payee_name: 'Utility Co',
        notes: 'seed-split',
        subtransactions: [
          { amount: -7000, category: power, notes: 'seed-split-power' },
          { amount: -5000, category: rent, notes: 'seed-split-rent' },
        ],
      },
    ]);
  });

  // Older releases leave the upload to the caller
  if (!(await findBudget(budgetName))?.groupId) {
    const { error } = await api.internal.send('upload-budget');
    if (error) {
      throw new Error(`Upload failed: ${error.reason}`);
    }
  }

  // Importing skips syncing, so budget something afterwards to send the first
  // sync messages too
  await api.setBudgetAmount(MONTH, (await getCategoryByName('Rent')).id, 90000);
  await api.sync();

  const budget = await findBudget(budgetName);
  if (!budget?.groupId) {
    throw new Error(`Budget "${budgetName}" was not uploaded`);
  }
  return { syncId: budget.groupId };
}

// Opens a budget, downloading it first if this client does not have it yet
async function open({ syncId }) {
  await api.downloadBudget(syncId);
  await api.sync();
  return null;
}

// Adds and edits data, the way a second device would
async function write({ label }) {
  const checking = await getAccountByName('Checking');
  const power = await getCategoryByName('Power');

  await api.addTransactions(checking.id, [
    {
      date: `${MONTH}-20`,
      amount: -1500,
      payee_name: `Payee ${label}`,
      category: power.id,
      notes: `added-by-${label}`,
    },
  ]);

  const rent = (await api.getTransactions(checking.id, ...ALL_TIME)).find(
    t => t.notes && t.notes.startsWith('seed-rent'),
  );
  if (!rent) {
    throw new Error('Seeded rent transaction not found');
  }
  await api.updateTransaction(rent.id, {
    notes: `seed-rent-edited-by-${label}`,
  });

  const newCategory = await api.createCategory({
    name: `Category ${label}`,
    group_id: power.group_id,
  });
  await api.setBudgetAmount(MONTH, newCategory, 2500);

  await api.sync();
  return null;
}

// Everything the scenarios compare, reduced to fields every release returns
async function snapshot() {
  const accounts = [];
  for (const account of await api.getAccounts()) {
    accounts.push({
      ...pick(account, ['id', 'name', 'offbudget', 'closed']),
      balance: await api.getAccountBalance(account.id),
    });
  }

  const transactions = [];
  for (const account of accounts) {
    for (const t of await api.getTransactions(account.id, ...ALL_TIME)) {
      transactions.push({
        ...pick(t, [
          'id',
          'account',
          'date',
          'amount',
          'payee',
          'category',
          'notes',
          'cleared',
          'is_parent',
        ]),
        subtransactions: (t.subtransactions ?? [])
          .map(sub => pick(sub, ['id', 'amount', 'category', 'notes']))
          .sort(byId),
      });
    }
  }

  const month = await api.getBudgetMonth(MONTH);

  return {
    accounts: accounts.sort(byId),
    transactions: transactions.sort(byId),
    categoryGroups: (await api.getCategoryGroups())
      .map(group => pick(group, ['id', 'name', 'is_income']))
      .sort(byId),
    categories: (await api.getCategories())
      .map(c => pick(c, ['id', 'name', 'group_id', 'is_income']))
      .sort(byId),
    payees: (await api.getPayees())
      .map(payee => pick(payee, ['id', 'name', 'transfer_acct']))
      .sort(byId),
    budget: {
      ...pick(month, ['toBudget', 'totalBudgeted', 'totalSpent']),
      categories: month.categoryGroups
        .flatMap(group => group.categories)
        .map(c => pick(c, ['id', 'budgeted', 'spent', 'balance']))
        .sort(byId),
    },
  };
}

const actions = { seed, open, write, snapshot };

async function run() {
  await api.init({ dataDir, serverURL, password });
  try {
    const results = [];
    for (const { action, ...args } of steps) {
      results.push(await actions[action](args));
    }
    return results;
  } finally {
    await api.shutdown();
  }
}

let output;
try {
  output = { results: await run() };
} catch (error) {
  output = { error: { message: String(error?.message ?? error) } };
}

// The API logs to stdout as well, so the result goes on a marked line of its
// own. Exit explicitly: some releases leave timers running after shutdown.
process.stdout.write(`\n${RESULT_MARKER}${JSON.stringify(output)}\n`, () => {
  process.exit(output.error ? 1 : 0);
});
