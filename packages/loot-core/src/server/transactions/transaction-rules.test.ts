import { aqlQuery } from '#server/aql';
import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';
import { Condition } from '#server/rules';
// @ts-strict-ignore
import { q } from '#shared/query';
import {
  extractTagsFromText,
  makeExactTagSetQueryFilter,
  makeTagAqlRegex,
} from '#shared/tags';

import {
  actionsReferenceBalance,
  applyActions,
  conditionsToAQL,
  deleteRule,
  getProbableCategory,
  getRules,
  insertRule,
  loadRules,
  makeRule,
  resetState,
  runRules,
  updateCategoryRules,
  updateRule,
} from './transaction-rules';

// TODO: write tests to make sure payee renaming is "pre" and category
// setting is "null" stage

beforeEach(async () => {
  await global.emptyDatabase()();
  resetState();
  await loadMappings();
});

async function getMatchingTransactions(conds) {
  const { filters } = conditionsToAQL(conds);
  const { data } = await aqlQuery(
    q('transactions').filter({ $and: filters }).select('*'),
  );
  return data;
}

describe('Transaction rules', () => {
  test('makeRule validates rule data', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => null);

    // Parse errors
    expect(makeRule({ conditions: '{', actions: '[]' })).toBe(null);
    expect(makeRule({ conditions: '[]', actions: '{' })).toBe(null);
    expect(makeRule({ conditions: '{}', actions: '{}' })).toBe(null);

    // This is valid
    expect(makeRule({ conditions: '[]', actions: '[]' })).not.toBe(null);

    // condition has invalid operator
    expect(
      makeRule({
        conditions: JSON.stringify([
          { op: 'noop', field: 'date', value: '2019-05' },
        ]),
        actions: JSON.stringify([
          { op: 'set', field: 'name', value: 'Sarah' },
          { op: 'set', field: 'category', value: 'Sarah' },
        ]),
      }),
    ).toBe(null);

    // setting an invalid field
    expect(
      makeRule({
        conditions: JSON.stringify([
          { op: 'is', field: 'date', value: '2019-05' },
        ]),
        actions: JSON.stringify([
          { op: 'set', field: 'notes', value: 'Sarah' },
          { op: 'set', field: 'invalid', value: 'Sarah' },
        ]),
      }),
    ).toBe(null);

    // condition has valid operator & setting valid fields
    expect(
      makeRule({
        conditions: JSON.stringify([
          { op: 'is', field: 'date', value: '2019-05' },
        ]),
        actions: JSON.stringify([
          { op: 'set', field: 'notes', value: 'Sarah' },
          { op: 'set', field: 'category', value: 'Sarah' },
        ]),
      }),
    ).not.toBe(null);

    spy.mockRestore();
  });

  test('insert a rule into the database', async () => {
    await loadRules();
    await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [],
      actions: [],
    });
    expect((await db.all<db.DbRule>('SELECT * FROM rules')).length).toBe(1);
    // Make sure it was projected
    expect(getRules().length).toBe(1);

    await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'date', value: '2019-05' }],
      actions: [
        { op: 'set', field: 'notes', value: 'Sarah' },
        { op: 'set', field: 'category', value: 'food' },
      ],
    });
    expect((await db.all<db.DbRule>('SELECT * FROM rules')).length).toBe(2);
    expect(getRules().length).toBe(2);

    const spy = vi.spyOn(console, 'warn').mockImplementation(() => null);

    // Try to insert an invalid rule (don't use `insertRule` because
    // that will validate the input)
    await db.insertWithUUID('rules', { conditions: '{', actions: '}' });
    // It will be in the database
    expect((await db.all<db.DbRule>('SELECT * FROM rules')).length).toBe(3);
    // But it will be ignored
    expect(getRules().length).toBe(2);

    spy.mockRestore();

    // Finally make sure the rule is actually in place and runs
    const transaction = await runRules({
      date: '2019-05-10',
      notes: '',
      category: null,
    });
    expect(transaction.date).toBe('2019-05-10');
    expect(transaction.notes).toBe('Sarah');
    expect(transaction.category).toBe('food');
  });

  test('update a rule in the database', async () => {
    await loadRules();
    const id = await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'kroger' }],
      actions: [
        { op: 'set', field: 'notes', value: 'Sarah' },
        { op: 'set', field: 'category', value: 'food' },
      ],
    });
    expect(getRules().length).toBe(1);

    let transaction = await runRules({
      imported_payee: 'Kroger',
      notes: '',
      category: null,
    });
    expect(transaction.imported_payee).toBe('Kroger');
    expect(transaction.notes).toBe('Sarah');
    expect(transaction.category).toBe('food');

    // Change the action
    await updateRule({
      id,
      actions: [{ op: 'set', field: 'category', value: 'bars' }],
    });
    expect(getRules().length).toBe(1);

    transaction = await runRules({
      imported_payee: 'Kroger',
      notes: '',
      category: null,
    });
    expect(transaction.imported_payee).toBe('Kroger');
    expect(transaction.notes).toBe('');
    expect(transaction.category).toBe('bars');

    // If changing the condition, make sure the rule is re-indexed
    await updateRule({
      id,
      conditions: [{ op: 'is', field: 'imported_payee', value: 'ABC' }],
    });
    transaction = await runRules({
      imported_payee: 'ABC',
      notes: '',
      category: null,
    });
    expect(transaction.category).toBe('bars');
    expect(getRules().length).toBe(1);
  });

  test('delete a rule in the database', async () => {
    await loadRules();
    const id = await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'kroger' }],
      actions: [
        { op: 'set', field: 'notes', value: 'Sarah' },
        { op: 'set', field: 'category', value: 'food' },
      ],
    });
    expect(getRules().length).toBe(1);

    let transaction = await runRules({
      payee: 'Kroger',
      notes: '',
      category: null,
    });
    expect(transaction.payee).toBe('Kroger');
    expect(transaction.category).toBe('food');

    await deleteRule(id);
    expect(getRules().length).toBe(0);
    transaction = await runRules({
      payee: 'Kroger',
      notes: '',
      category: null,
    });
    expect(transaction.payee).toBe('Kroger');
    expect(transaction.category).toBe(null);
  });

  test('payee rules match after a staged formula sets payee name', async () => {
    await loadRules();

    await db.insertPayee({ id: 'amazon_id', name: 'Amazon' });

    await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'AMZN MKTP' }],
      actions: [
        {
          op: 'set',
          field: 'payee_name',
          value: null,
          options: { formula: '="Amazon"' },
        },
      ],
    });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'amazon_id' }],
      actions: [{ op: 'set', field: 'category', value: 'shopping' }],
    });

    const transaction = await runRules({
      imported_payee: 'AMZN MKTP',
      payee: null,
      category: null,
    });

    expect(transaction.payee).toBe('amazon_id');
    expect(transaction.category).toBe('shopping');
  });

  test('runRules resolves payee names to a fake id in preview', async () => {
    await loadRules();

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'Bakkerij' }],
      actions: [{ op: 'set', field: 'payee_name', value: 'New Payee' }],
    });

    const trans = {
      imported_payee: 'Bakkerij',
      payee: null,
      category: null,
    };

    // A preview resolves the name without creating the payee.
    const previewed = await runRules(trans, null, { isPreview: true });
    expect(previewed.payee).toBeTruthy();
    expect(await db.getPayeeByName('New Payee')).toBe(null);

    // The same payee name resolves to the same fake id across previews.
    const previewedAgain = await runRules(trans, null, { isPreview: true });
    expect(previewedAgain.payee).toBe(previewed.payee);

    // Outside a preview the payee is created as before.
    const imported = await runRules(trans);
    const payee = await db.getPayeeByName('New Payee');
    expect(payee).not.toBe(null);
    expect(imported.payee).toBe(payee.id);
  });

  test('loadRules loads all the rules', async () => {
    await loadRules();
    await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'contains', field: 'imported_payee', value: 'lowes' }],
      actions: [{ op: 'set', field: 'payee', value: 'lowes' }],
    });

    await insertRule({
      stage: 'post',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'kroger' }],
      actions: [{ op: 'set', field: 'notes', value: 'Sarah' }],
    });

    resetState();

    expect(getRules().length).toBe(0);
    await loadRules();
    expect(getRules().length).toBe(2);

    let transaction = await runRules({
      imported_payee: 'blah Lowes blah',
      payee: null,
      category: null,
    });
    expect(transaction.payee).toBe('lowes');

    transaction = await runRules({
      imported_payee: 'kroger',
      category: null,
    });
    expect(transaction.notes).toBe('Sarah');
  });

  test('ids in rules are migrated as mapping changes', async () => {
    await loadRules();

    await db.insertPayee({ id: 'home_id', name: 'home' });
    await db.insertPayee({ id: 'lowes_id', name: 'lowes' });
    await db.insertCategoryGroup({ name: 'group' });
    await db.insertCategory({
      id: 'food_id',
      name: 'food',
      cat_group: 'group',
    });
    await db.insertCategory({
      id: 'beer_id',
      name: 'beer',
      cat_group: 'group',
    });

    await insertRule({
      id: 'one',
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'contains', field: 'imported_payee', value: 'lowes' }],
      actions: [{ op: 'set', field: 'payee', value: 'lowes_id' }],
    });

    await insertRule({
      id: 'two',
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [
        { op: 'is', field: 'payee', value: 'lowes_id' },
        { op: 'is', field: 'category', value: 'food_id' },
      ],
      actions: [{ op: 'set', field: 'notes', value: 'Sarah' }],
    });

    let rule1 = getRules().find(r => r.id === 'one');
    let rule2 = getRules().find(r => r.id === 'two');

    expect(rule1.actions[0].value).toBe('lowes_id');
    expect(rule2.conditions[0].value).toBe('lowes_id');
    await db.mergePayees('home_id', ['lowes_id']);
    expect(rule1.actions[0].value).toBe('home_id');
    expect(rule2.conditions[0].value).toBe('home_id');

    expect(rule2.conditions[1].value).toBe('food_id');
    await db.deleteCategory({ id: 'food_id' }, 'beer_id');
    expect(rule2.conditions[1].value).toBe('beer_id');

    await loadRules();

    // Make sure mappings work when loading fresh
    rule1 = getRules().find(r => r.id === 'one');
    rule2 = getRules().find(r => r.id === 'two');
    expect(rule1.actions[0].value).toBe('home_id');
    expect(rule2.conditions[0].value).toBe('home_id');
    expect(rule2.conditions[1].value).toBe('beer_id');
  });

  test('await runRules runs all the rules in each phase', async () => {
    await loadRules();
    await insertRule({
      stage: 'post',
      conditionsOp: 'and',
      conditions: [
        {
          op: 'oneOf',
          field: 'payee',
          value: ['kroger', 'kroger1', 'kroger2', 'kroger3', 'kroger4'],
        },
      ],
      actions: [{ op: 'set', field: 'notes', value: 'got it2' }],
    });

    await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: '123 kroger' }],
      actions: [{ op: 'set', field: 'payee', value: 'kroger3' }],
    });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [
        { op: 'contains', field: 'imported_payee', value: 'kroger' },
      ],
      actions: [{ op: 'set', field: 'payee', value: 'kroger4' }],
    });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'kroger4' }],
      actions: [{ op: 'set', field: 'notes', value: 'got it' }],
    });

    expect(
      await runRules({
        imported_payee: '123 kroger',
        date: '2020-08-11',
        amount: 50,
      }),
    ).toEqual({
      date: '2020-08-11',
      imported_payee: '123 kroger',
      payee: 'kroger4',
      amount: 50,
      notes: 'got it2',
    });
  });

  test('"payee is nothing" matches a transaction without a payee field', async () => {
    await loadRules();
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: null }],
      actions: [{ op: 'set', field: 'notes', value: 'no payee' }],
    });

    // Bank sync leaves `payee` out entirely when the import has no payee
    expect(
      await runRules({
        imported_payee: 'kroger',
        date: '2020-08-11',
        amount: 50,
      }),
    ).toEqual({
      imported_payee: 'kroger',
      date: '2020-08-11',
      amount: 50,
      notes: 'no payee',
    });

    // A payee set by a rule action is kept
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: null }],
      actions: [{ op: 'set', field: 'payee', value: 'kroger' }],
    });
    expect(
      await runRules({
        imported_payee: 'kroger',
        date: '2020-08-11',
        amount: 50,
      }),
    ).toEqual({
      imported_payee: 'kroger',
      date: '2020-08-11',
      amount: 50,
      payee: 'kroger',
      notes: 'no payee',
    });
  });

  test('"category is nothing" matches a transaction without a category field', async () => {
    await loadRules();
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'category', value: null }],
      actions: [{ op: 'set', field: 'notes', value: 'no category' }],
    });

    expect(
      await runRules({
        payee: 'kroger',
        date: '2020-08-11',
        amount: 50,
      }),
    ).toEqual({
      payee: 'kroger',
      date: '2020-08-11',
      amount: 50,
      notes: 'no category',
    });
  });

  test('category_group condition matches categories in that group (live)', async () => {
    await loadRules();
    const billsGroupId = await db.insertCategoryGroup({ name: 'Bills' });
    const electricId = await db.insertCategory({
      name: 'Electric',
      cat_group: billsGroupId,
    });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'category_group', value: billsGroupId }],
      actions: [{ op: 'set', field: 'notes', value: 'bills-matched' }],
    });

    const transaction = await runRules({
      date: '2020-01-01',
      category: electricId,
      notes: '',
    });

    expect(transaction.notes).toBe('bills-matched');
    expect(transaction).not.toHaveProperty('category_group');
  });

  test('category_group condition does not match an unrelated group (live)', async () => {
    await loadRules();
    const billsGroupId = await db.insertCategoryGroup({ name: 'Bills' });
    const funGroupId = await db.insertCategoryGroup({ name: 'Fun' });
    const moviesId = await db.insertCategory({
      name: 'Movies',
      cat_group: funGroupId,
    });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'category_group', value: billsGroupId }],
      actions: [{ op: 'set', field: 'notes', value: 'bills-matched' }],
    });

    const transaction = await runRules({
      date: '2020-01-01',
      category: moviesId,
      notes: '',
    });

    expect(transaction.notes).toBe('');
    expect(transaction).not.toHaveProperty('category_group');
  });

  test('category_group condition observes a category set earlier in the same rule chain (live)', async () => {
    await loadRules();
    const billsGroupId = await db.insertCategoryGroup({ name: 'Bills' });
    const electricId = await db.insertCategory({
      name: 'Electric',
      cat_group: billsGroupId,
    });
    await db.insertPayee({ id: 'power_co_id', name: 'Power Co' });

    // Runs first (pre stage): sets category based on payee. Nothing
    // about category_group is checked here.
    await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'power_co_id' }],
      actions: [{ op: 'set', field: 'category', value: electricId }],
    });

    // Runs after (post stage): checks category_group. This should see
    // the category the *first* rule just set, not whatever the
    // transaction started with.
    await insertRule({
      stage: 'post',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'category_group', value: billsGroupId }],
      actions: [{ op: 'set', field: 'notes', value: 'bills-matched' }],
    });

    const transaction = await runRules({
      date: '2020-01-01',
      payee: 'power_co_id',
      category: null,
      notes: '',
    });

    expect(transaction.category).toBe(electricId);
    expect(transaction.notes).toBe('bills-matched');
  });

  test('account_group condition matches accounts in that group (live)', async () => {
    await loadRules();
    const savingsGroupId = await db.insertAccountGroup({ name: 'Savings' });
    const saverId = await db.insertAccount({
      name: 'saver',
      account_group_id: savingsGroupId,
    });
    const looseId = await db.insertAccount({ name: 'loose' });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'account_group', value: savingsGroupId }],
      actions: [{ op: 'set', field: 'notes', value: 'savings-matched' }],
    });

    const grouped = await runRules({
      date: '2020-01-01',
      account: saverId,
      notes: '',
    });
    const ungrouped = await runRules({
      date: '2020-01-01',
      account: looseId,
      notes: '',
    });

    expect(grouped.notes).toBe('savings-matched');
    expect(grouped).not.toHaveProperty('account_group');
    expect(ungrouped.notes).toBe('');
    expect(ungrouped).not.toHaveProperty('account_group');
  });

  test('account_group isNot condition matches ungrouped accounts (live)', async () => {
    await loadRules();
    const savingsGroupId = await db.insertAccountGroup({ name: 'Savings' });
    const looseId = await db.insertAccount({ name: 'loose' });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [
        { op: 'isNot', field: 'account_group', value: savingsGroupId },
      ],
      actions: [{ op: 'set', field: 'notes', value: 'not-savings' }],
    });

    const transaction = await runRules({
      date: '2020-01-01',
      account: looseId,
      notes: '',
    });

    expect(transaction.notes).toBe('not-savings');
  });

  test('account_group condition observes an account set earlier in the same rule chain (live)', async () => {
    await loadRules();
    const savingsGroupId = await db.insertAccountGroup({ name: 'Savings' });
    const saverId = await db.insertAccount({
      name: 'saver',
      account_group_id: savingsGroupId,
    });
    const looseId = await db.insertAccount({ name: 'loose' });
    await db.insertPayee({ id: 'bank_id', name: 'Bank' });

    await insertRule({
      stage: 'pre',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'bank_id' }],
      actions: [{ op: 'set', field: 'account', value: saverId }],
    });

    await insertRule({
      stage: 'post',
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'account_group', value: savingsGroupId }],
      actions: [{ op: 'set', field: 'notes', value: 'savings-matched' }],
    });

    const transaction = await runRules({
      date: '2020-01-01',
      account: looseId,
      payee: 'bank_id',
      notes: '',
    });

    expect(transaction.account).toBe(saverId);
    expect(transaction.notes).toBe('savings-matched');
    expect(transaction).not.toHaveProperty('account_group');
  });

  test('transactions can be queried by rule', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const categoryGroupId = await db.insertCategoryGroup({ name: 'general' });
    const foodCategoryId = await db.insertCategory({
      name: 'food',
      cat_group: categoryGroupId,
    });
    const krogerId = await db.insertPayee({ name: 'kroger' });
    const lowesId = await db.insertPayee({
      name: 'lowes',
      category: foodCategoryId,
    });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      payee: krogerId,
      category: foodCategoryId,
      notes: 'barr',
      amount: 353,
    });
    await db.insertTransaction({
      id: '2',
      date: '2020-10-15',
      account,
      payee: krogerId,
      notes: 'fooo',
      amount: 453,
    });
    await db.insertTransaction({
      id: '3',
      date: '2020-10-15',
      account,
      payee: lowesId,
      notes: 'FooO',
      amount: -322,
    });
    await db.insertTransaction({
      id: '4',
      date: '2020-10-16',
      account,
      payee: lowesId,
      notes: null,
      amount: 101,
    });
    await db.insertTransaction({
      id: '5',
      date: '2020-10-16',
      account,
      payee: lowesId,
      category: foodCategoryId,
      notes: '',
      amount: 124,
    });

    let transactions = await getMatchingTransactions([
      { field: 'date', op: 'is', value: '2020-10-15' },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['2', '3']);

    transactions = await getMatchingTransactions([
      { field: 'payee', op: 'is', value: lowesId },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['4', '5', '3']);

    transactions = await getMatchingTransactions([
      { field: 'amount', op: 'is', value: 353 },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['1']);

    transactions = await getMatchingTransactions([
      { field: 'notes', op: 'is', value: 'FooO' },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['2', '3']);

    transactions = await getMatchingTransactions([
      { field: 'notes', op: 'contains', value: 'oo' },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['2', '3']);

    transactions = await getMatchingTransactions([
      { field: 'notes', op: 'is', value: 'barr' },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['1']);

    transactions = await getMatchingTransactions([
      { field: 'notes', op: 'is', value: '' },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['4', '5']);

    transactions = await getMatchingTransactions([
      { field: 'amount', op: 'gt', value: 300 },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['2', '1']);

    transactions = await getMatchingTransactions([
      { field: 'amount', op: 'gt', value: 400 },
      { field: 'amount', op: 'lt', value: 500 },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['2']);

    transactions = await getMatchingTransactions([
      { field: 'amount', op: 'gt', value: 300, options: { inflow: true } },
      { field: 'amount', op: 'lt', value: 400, options: { inflow: true } },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['1']);

    // If `inflow` is true, it should never return outflow transactions
    transactions = await getMatchingTransactions([
      { field: 'amount', op: 'gt', value: -1000, options: { inflow: true } },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['4', '5', '2', '1']);

    // Same thing for `outflow`: never return `inflow` transactions
    transactions = await getMatchingTransactions([
      { field: 'amount', op: 'gt', value: 300, options: { outflow: true } },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['3']);

    transactions = await getMatchingTransactions([
      { field: 'date', op: 'gt', value: '2020-10-10' },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['4', '5', '2', '3']);

    //Condition special cases
    //is category null
    transactions = await getMatchingTransactions([
      { field: 'category', op: 'is', value: null },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['4', '2', '3']);

    //category is not X
    transactions = await getMatchingTransactions([
      { field: 'category', op: 'isNot', value: null },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['5', '1']);

    // todo: isapprox
  });

  test('transactions can be queried by account group', async () => {
    await loadRules();
    const savingsGroupId = await db.insertAccountGroup({ name: 'Savings' });
    const cardsGroupId = await db.insertAccountGroup({ name: 'Cards' });
    const saver = await db.insertAccount({
      name: 'saver',
      account_group_id: savingsGroupId,
    });
    const amex = await db.insertAccount({
      name: 'amex',
      account_group_id: cardsGroupId,
    });
    const loose = await db.insertAccount({ name: 'loose' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account: saver,
      amount: 100,
    });
    await db.insertTransaction({
      id: '2',
      date: '2020-10-02',
      account: amex,
      amount: -200,
    });
    await db.insertTransaction({
      id: '3',
      date: '2020-10-03',
      account: loose,
      amount: 300,
    });

    let transactions = await getMatchingTransactions([
      { field: 'account_group', op: 'is', value: savingsGroupId },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['1']);

    transactions = await getMatchingTransactions([
      { field: 'account_group', op: 'isNot', value: savingsGroupId },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['3', '2']);

    transactions = await getMatchingTransactions([
      {
        field: 'account_group',
        op: 'oneOf',
        value: [savingsGroupId, cardsGroupId],
      },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['2', '1']);

    transactions = await getMatchingTransactions([
      { field: 'account_group', op: 'notOneOf', value: [cardsGroupId] },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['3', '1']);

    transactions = await getMatchingTransactions([
      { field: 'account_group', op: 'contains', value: 'sav' },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['1']);
  });

  test('account_group conditions map to the account group id path', () => {
    const { filters } = conditionsToAQL([
      { field: 'account_group', op: 'is', value: 'g1' },
    ]);
    expect(filters).toStrictEqual([
      { 'account.account_group_id': { $eq: 'g1' } },
    ]);
  });

  describe('string conditions with a value starting with $ or :', () => {
    const notes = [
      '$Netflix',
      ':Netflix',
      '$notes',
      '\\$Netflix',
      '\\:Netflix',
      'plain',
    ];

    async function insertNotes() {
      const account = await db.insertAccount({ name: 'bank' });
      for (const [i, note] of notes.entries()) {
        await db.insertTransaction({
          id: String(i),
          date: '2026-01-01',
          account,
          notes: note,
          imported_payee: note,
          amount: 100,
        });
      }
    }

    test.each(notes)('"is" finds notes %s', async note => {
      await insertNotes();
      const transactions = await getMatchingTransactions([
        { field: 'notes', op: 'is', value: note },
      ]);
      expect(transactions.map(t => t.notes)).toEqual([note]);
    });

    test.each(notes)('"isNot" excludes notes %s', async note => {
      await insertNotes();
      const transactions = await getMatchingTransactions([
        { field: 'notes', op: 'isNot', value: note },
      ]);
      expect(transactions.map(t => t.notes).sort()).toEqual(
        notes.filter(n => n !== note).sort(),
      );
    });

    test('"matches" finds notes with a regex starting with :', async () => {
      await insertNotes();
      const transactions = await getMatchingTransactions([
        { field: 'notes', op: 'matches', value: ':Netflix' },
      ]);
      expect(transactions.map(t => t.notes).sort()).toEqual(
        [':Netflix', '\\:Netflix'].sort(),
      );
    });

    test('"contains" and "doesNotContain" with text starting with $', async () => {
      await insertNotes();
      const containing = await getMatchingTransactions([
        { field: 'notes', op: 'contains', value: '$Net' },
      ]);
      expect(containing.map(t => t.notes).sort()).toEqual(
        ['$Netflix', '\\$Netflix'].sort(),
      );

      const notContaining = await getMatchingTransactions([
        { field: 'notes', op: 'doesNotContain', value: '$Net' },
      ]);
      expect(notContaining.map(t => t.notes).sort()).toEqual(
        notes.filter(n => !n.includes('$Net')).sort(),
      );
    });

    test('"oneOf" and "notOneOf" with values starting with $ or :', async () => {
      await insertNotes();
      const oneOf = await getMatchingTransactions([
        {
          field: 'imported_payee',
          op: 'oneOf',
          value: ['$Netflix', ':Netflix'],
        },
      ]);
      expect(oneOf.map(t => t.imported_payee).sort()).toEqual(
        ['$Netflix', ':Netflix'].sort(),
      );

      const notOneOf = await getMatchingTransactions([
        {
          field: 'imported_payee',
          op: 'notOneOf',
          value: ['$Netflix', ':Netflix'],
        },
      ]);
      expect(notOneOf.map(t => t.imported_payee).sort()).toEqual(
        notes.filter(n => n !== '$Netflix' && n !== ':Netflix').sort(),
      );
    });
  });

  describe('"contains" conditions with a value that has %, ? or a backslash', () => {
    const notes = [
      '50% off',
      '500 off',
      'what?',
      'whats',
      'a?c',
      'abc',
      'c:\\temp',
      'c:temp',
      '\\$5 fee',
      '$5 fee',
      'a\\:b',
      'a:b',
    ];
    const values = [
      '50%',
      '%',
      '?',
      'what?',
      'a?c',
      '\\',
      '\\t',
      'c:\\',
      '\\$',
      '\\:',
    ];

    async function insertNotes() {
      const account = await db.insertAccount({ name: 'bank' });
      for (const [i, note] of notes.entries()) {
        await db.insertTransaction({
          id: String(i),
          date: '2026-01-01',
          account,
          notes: note,
          amount: 100,
        });
      }
    }

    test.each(values)('"contains" finds notes with %s', async value => {
      await insertNotes();
      const expected = notes.filter(n => n.includes(value)).sort();

      const transactions = await getMatchingTransactions([
        { field: 'notes', op: 'contains', value },
      ]);
      expect(transactions.map(t => t.notes).sort()).toEqual(expected);

      const condition = new Condition('contains', 'notes', value, null);
      expect(notes.filter(n => condition.eval({ notes: n })).sort()).toEqual(
        expected,
      );
    });

    test.each(values)(
      '"doesNotContain" leaves out notes with %s',
      async value => {
        await insertNotes();
        const transactions = await getMatchingTransactions([
          { field: 'notes', op: 'doesNotContain', value },
        ]);
        expect(transactions.map(t => t.notes).sort()).toEqual(
          notes.filter(n => !n.includes(value)).sort(),
        );
      },
    );

    test('"contains" on a payee matches the name as plain text', async () => {
      const account = await db.insertAccount({ name: 'bank' });
      for (const [i, name] of ['50% club', '500 club'].entries()) {
        const payee = await db.insertPayee({ name });
        await db.insertTransaction({
          id: String(i),
          date: '2026-01-01',
          account,
          payee,
          amount: 100,
        });
      }

      const transactions = await getMatchingTransactions([
        { field: 'payee', op: 'contains', value: '50%' },
      ]);
      expect(transactions.map(t => t.id)).toEqual(['0']);
    });
  });

  test('transactions can be queried by hasTags', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #tagContent',
      amount: 123,
    });

    await db.insertTransaction({
      id: '2',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_1 issue',
      amount: 123,
    });

    const transactions = await getMatchingTransactions([
      { field: 'notes', op: 'hasTags', value: '#Tag_1' },
    ]);

    expect(transactions.map(t => t.id)).toEqual(['2']);
  });

  test('exact tag drill-down agrees with tag extraction at hashtag and regex boundaries', async () => {
    const account = await db.insertAccount({ name: 'bank' });
    const scope = ['red', 'circle', '$splurge', 'a.b', 'a+b', 'Red'];
    const notes = [
      '#red#circle',
      '##red',
      '#red##circle',
      '#redder',
      'text#red',
      '#Red',
      '#red #red',
      '#$splurge',
      '#a.b',
      '#axb',
      '#a+b',
      '#red\n#circle',
      null,
    ];
    for (const [index, note] of notes.entries()) {
      await db.insertTransaction({
        id: String(index),
        date: '2026-01-01',
        account,
        notes: note,
        amount: 100,
      });
    }

    for (const note of notes) {
      const bucket = extractTagsFromText(note ?? '')
        .filter(tag => scope.includes(tag))
        .sort();
      const { data } = await aqlQuery(
        q('transactions')
          .filter(makeExactTagSetQueryFilter(bucket, scope))
          .select('id'),
      );
      const expectedIds = notes.flatMap((candidate, index) => {
        const tags = extractTagsFromText(candidate ?? '')
          .filter(tag => scope.includes(tag))
          .sort();
        return JSON.stringify(tags) === JSON.stringify(bucket)
          ? [String(index)]
          : [];
      });
      expect(data.map(row => row.id).sort()).toEqual(expectedIds.sort());
    }

    const { data } = await aqlQuery(
      q('transactions').filter(makeExactTagSetQueryFilter([], [])).select('id'),
    );
    expect(data).toHaveLength(notes.length);
  });

  test('transactions can be queried by their exact tag set within a scope', async () => {
    const account = await db.insertAccount({ name: 'bank' });
    const payee = await db.insertPayee({ name: 'payee' });
    const notes = [
      '#red',
      '#circle #red',
      '#red #blue',
      '#redder',
      null,
      '#blue',
    ];

    await Promise.all(
      notes.map((note, index) =>
        db.insertTransaction({
          id: String(index + 1),
          date: '2020-10-01',
          account,
          payee,
          notes: note,
          amount: 123,
        }),
      ),
    );

    async function query(tagNames: string[], scopeTagNames: string[]) {
      const { data } = await aqlQuery(
        q('transactions')
          .filter(makeExactTagSetQueryFilter(tagNames, scopeTagNames))
          .select('id'),
      );
      return data.map(transaction => transaction.id);
    }

    await expect(
      query(
        ['circle', 'red'],
        [
          'mortgage',
          'circle',
          'red',
          'groceries',
          '$splurge',
          'online-shopping',
          'subscription',
          'utilities',
        ],
      ),
    ).resolves.toEqual(['2']);
    await expect(query(['red'], ['circle', 'red'])).resolves.toEqual([
      '1',
      '3',
    ]);
    await expect(query([], ['circle', 'red'])).resolves.toEqual([
      '4',
      '5',
      '6',
    ]);
  });

  test('transactions can be queried by a notes regex that is still being typed', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      notes: 'Invoice #123',
      amount: 123,
    });

    // An incomplete pattern matches nothing instead of failing the query
    for (const value of ['#\\', '#[', '#\\d+(']) {
      const transactions = await getMatchingTransactions([
        { field: 'notes', op: 'matches', value },
      ]);
      expect(transactions).toEqual([]);
    }

    const transactions = await getMatchingTransactions([
      { field: 'notes', op: 'matches', value: '#\\d+' },
    ]);
    expect(transactions.map(t => t.id)).toEqual(['1']);
  });

  test('transactions can be queried by hasTags if no "#" is included', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #tagContent',
      amount: 123,
    });

    await db.insertTransaction({
      id: '2',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_1 issue',
      amount: 123,
    });

    const transactions = await getMatchingTransactions([
      { field: 'notes', op: 'hasTags', value: 'Tag_1' },
    ]);

    expect(transactions.map(t => t.id)).toEqual(['2']);
  });

  test('transactions can be queried by hasTags with multiple tags present', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_1',
      amount: 123,
    });

    await db.insertTransaction({
      id: '2',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_1 #Tag_2 issue',
      amount: 123,
    });

    const transactions = await getMatchingTransactions([
      { field: 'notes', op: 'hasTags', value: '#Tag_1 #Tag_2' },
    ]);

    expect(transactions.map(t => t.id)).toEqual(['2']);
  });

  test('transactions can be queried by hasNoneOfTags', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });

    const notesById = {
      '1': 'a #Tag_1',
      '2': '#Tag_2 b',
      '3': 'plain',
      '4': null,
      '5': '##Tag_1',
      '6': '#Tag_10',
      '7': '#tag_1',
    };
    for (const [id, notes] of Object.entries(notesById)) {
      await db.insertTransaction({
        id,
        date: '2020-10-01',
        account,
        notes,
        amount: 123,
      });
    }

    const matching = await getMatchingTransactions([
      { field: 'notes', op: 'hasNoneOfTags', value: '#Tag_1 #Tag_2' },
    ]);
    expect(matching.map(t => t.id).sort()).toEqual(['3', '4', '5', '6', '7']);

    const withoutTag = await getMatchingTransactions([
      { field: 'notes', op: 'hasNoneOfTags', value: '#' },
    ]);
    expect(withoutTag).toEqual([]);
  });

  test('hasNoneOfTags on payee_name builds a case-sensitive filter', () => {
    const { filters, errors } = conditionsToAQL([
      { field: 'payee_name', op: 'hasNoneOfTags', value: '#online' },
    ]);
    expect(errors).toEqual([]);
    expect(filters).toEqual([
      {
        $and: [
          {
            payee_name: {
              $transform: undefined,
              $notregexp: makeTagAqlRegex('#online'),
            },
          },
        ],
      },
    ]);
  });

  test('transactions can be queried by hasTags when tag starts with dollar', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #$Bug_Test issue',
      amount: 123,
    });

    await db.insertTransaction({
      id: '2',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_1 issue',
      amount: 123,
    });

    const transactions = await getMatchingTransactions([
      { field: 'notes', op: 'hasTags', value: '#$Bug_Test' },
    ]);

    expect(transactions.map(t => t.id)).toEqual(['1']);
  });

  test('transactions can be queried by hasTags when tag has a backslash before a colon', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      notes: 'Follow up #a\\:b issue',
      amount: 123,
    });

    await db.insertTransaction({
      id: '2',
      date: '2020-10-01',
      account,
      notes: 'Follow up #a:b issue',
      amount: 123,
    });

    const withBackslash = await getMatchingTransactions([
      { field: 'notes', op: 'hasTags', value: '#a\\:b' },
    ]);
    expect(withBackslash.map(t => t.id)).toEqual(['1']);

    const withoutBackslash = await getMatchingTransactions([
      { field: 'notes', op: 'hasTags', value: '#a:b' },
    ]);
    expect(withoutBackslash.map(t => t.id)).toEqual(['2']);
  });

  test('transactions can be queried by hasAnyTag with two tags returns everything', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_2 issue',
      amount: 123,
    });

    await db.insertTransaction({
      id: '2',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_1 issue',
      amount: 123,
    });

    await db.insertTransaction({
      id: '3',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_3 issue',
      amount: 123,
    });

    const transactions = await getMatchingTransactions([
      { field: 'notes', op: 'hasAnyTag', value: '#Tag_1 Tag_2' },
    ]);

    expect(transactions.map(t => t.id)).toEqual(['1', '2']);
  });

  test('transactions can be queried by hasAnyTag with one tag', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    await db.insertTransaction({
      id: '1',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_2 issue',
      amount: 123,
    });

    await db.insertTransaction({
      id: '2',
      date: '2020-10-01',
      account,
      payee: payeeId,
      notes: 'Follow up #Tag_1 issue',
      amount: 123,
    });

    const transactions = await getMatchingTransactions([
      { field: 'notes', op: 'hasAnyTag', value: '##Tag_1' },
    ]);

    expect(transactions.map(t => t.id)).toEqual(['2']);
  });

  test('date isbetween builds an inclusive range condition', () => {
    const { filters } = conditionsToAQL([
      {
        field: 'date',
        op: 'isbetween',
        value: { num1: '2020-10-05', num2: '2020-10-15' },
      },
    ]);
    expect(filters).toStrictEqual([
      { date: [{ $gte: '2020-10-05' }, { $lte: '2020-10-15' }] },
    ]);

    // The bounds may be given in either order
    const { filters: reversed } = conditionsToAQL([
      {
        field: 'date',
        op: 'isbetween',
        value: { num1: '2020-10-15', num2: '2020-10-05' },
      },
    ]);
    expect(reversed).toStrictEqual(filters);
  });

  test('transactions can be queried by a date range', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    for (const [id, date] of [
      ['1', '2020-10-04'],
      ['2', '2020-10-05'],
      ['3', '2020-10-10'],
      ['4', '2020-10-15'],
      ['5', '2020-10-16'],
    ]) {
      await db.insertTransaction({
        id,
        date,
        account,
        payee: payeeId,
        amount: 1,
      });
    }

    // Both bounds are inclusive
    const transactions = await getMatchingTransactions([
      {
        field: 'date',
        op: 'isbetween',
        value: { num1: '2020-10-05', num2: '2020-10-15' },
      },
    ]);
    expect(transactions.map(t => t.id).sort()).toEqual(['2', '3', '4']);
  });

  test('amount isbetween builds an inclusive range condition', () => {
    const { filters } = conditionsToAQL([
      { field: 'amount', op: 'isbetween', value: { num1: 1000, num2: 5000 } },
    ]);
    expect(filters).toStrictEqual([
      { $and: [{ amount: { $gte: 1000 } }, { amount: { $lte: 5000 } }] },
    ]);

    // The bounds may be given in either order
    const { filters: reversed } = conditionsToAQL([
      { field: 'amount', op: 'isbetween', value: { num1: 5000, num2: 1000 } },
    ]);
    expect(reversed).toStrictEqual(filters);
  });

  test('amount isbetween keeps the inflow/outflow sign handling', () => {
    const { filters: outflow } = conditionsToAQL([
      {
        field: 'amount',
        op: 'isbetween',
        options: { outflow: true },
        value: { num1: 1000, num2: 5000 },
      },
    ]);
    expect(outflow).toStrictEqual([
      {
        $and: [
          { amount: { $lte: 0 } },
          { amount: { $transform: '$neg', $gte: 1000 } },
          { amount: { $transform: '$neg', $lte: 5000 } },
        ],
      },
    ]);

    const { filters: inflow } = conditionsToAQL([
      {
        field: 'amount',
        op: 'isbetween',
        options: { inflow: true },
        value: { num1: 1000, num2: 5000 },
      },
    ]);
    expect(inflow).toStrictEqual([
      {
        $and: [
          { amount: { $gte: 0 } },
          { amount: { $gte: 1000 } },
          { amount: { $lte: 5000 } },
        ],
      },
    ]);
  });

  test('transactions can be queried by an outflow amount range', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    for (const [id, amount] of [
      ['1', -500],
      ['2', -1000],
      ['3', -3000],
      ['4', -5000],
      ['5', -6000],
      // An inflow of the same magnitude must not be picked up
      ['6', 3000],
    ]) {
      await db.insertTransaction({
        id,
        date: '2020-10-01',
        account,
        payee: payeeId,
        amount,
      });
    }

    // Outflow bounds are positive magnitudes, and both are inclusive
    const transactions = await getMatchingTransactions([
      {
        field: 'amount',
        op: 'isbetween',
        options: { outflow: true },
        value: { num1: 1000, num2: 5000 },
      },
    ]);
    expect(transactions.map(t => t.id).sort()).toEqual(['2', '3', '4']);

    const inflowTransactions = await getMatchingTransactions([
      {
        field: 'amount',
        op: 'isbetween',
        options: { inflow: true },
        value: { num1: 1000, num2: 5000 },
      },
    ]);
    expect(inflowTransactions.map(t => t.id)).toEqual(['6']);
  });

  test('a zero amount stays inside a zero-bound inflow or outflow range', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    const payeeId = await db.insertPayee({ name: 'payee' });

    for (const [id, amount] of [
      ['1', 0],
      ['2', -3000],
      ['3', 3000],
    ]) {
      await db.insertTransaction({
        id,
        date: '2020-10-01',
        account,
        payee: payeeId,
        amount,
      });
    }

    const value = { num1: 0, num2: 5000 };

    const outflow = await getMatchingTransactions([
      { field: 'amount', op: 'isbetween', options: { outflow: true }, value },
    ]);
    expect(outflow.map(t => t.id).sort()).toEqual(['1', '2']);

    const inflow = await getMatchingTransactions([
      { field: 'amount', op: 'isbetween', options: { inflow: true }, value },
    ]);
    expect(inflow.map(t => t.id).sort()).toEqual(['1', '3']);

    // The query results must agree with the in-memory rule evaluation
    const outflowCond = new Condition('isbetween', 'amount', value, {
      outflow: true,
    });
    const inflowCond = new Condition('isbetween', 'amount', value, {
      inflow: true,
    });
    expect(outflowCond.eval({ amount: 0 })).toBe(true);
    expect(inflowCond.eval({ amount: 0 })).toBe(true);
  });

  test('and sub expression builds $and condition', async () => {
    const conds = [{ field: 'category', op: 'is', value: null }];
    const { filters } = conditionsToAQL(conds);
    expect(filters).toStrictEqual([
      {
        $and: [
          { category: { $eq: null } },
          { transfer_id: { $eq: null } },
          { is_parent: { $eq: false } },
        ],
      },
    ]);
  });
});

describe('Learning categories', () => {
  function expectCategoryRule(rule, category, expectedPayee) {
    expect(rule.conditions.length).toBe(1);
    expect(rule.conditions[0].op).toBe('is');
    expect(rule.conditions[0].field).toBe('payee');
    expect(rule.conditions[0].value).toBe(expectedPayee);
    expect(rule.actions.length).toBe(1);
    expect(rule.actions[0].op).toBe('set');
    expect(rule.actions[0].field).toBe('category');
    expect(rule.actions[0].value).toBe(category);
  }

  async function expectRuleAfterInsert(
    transaction,
    expectedCategory,
    expectedRuleCount = 1,
    expectedPayee = 'foo',
  ) {
    await db.insertTransaction(transaction);
    await updateCategoryRules([transaction]);
    expect(getRules().length).toBe(expectedRuleCount);

    if (expectedRuleCount > 0) {
      expectCategoryRule(
        getRules()[expectedRuleCount - 1],
        expectedCategory,
        expectedPayee,
      );
    }
  }

  async function loadData() {
    await loadRules();
    await db.insertAccount({ id: 'acct', name: 'acct' });
    await db.insertCategoryGroup({ id: 'catg', name: 'catg' });
    await db.insertCategory({ id: 'food', name: 'food', cat_group: 'catg' });
    await db.insertCategory({ id: 'beer', name: 'beer', cat_group: 'catg' });
    await db.insertCategory({ id: 'fun', name: 'fun', cat_group: 'catg' });
    await db.insertPayee({ id: 'foo', name: 'foo' });
    await db.insertPayee({ id: 'bar', name: 'bar' });
  }

  test('getProbableCategory estimates a category winner', () => {
    let winner = getProbableCategory([{ category: 'foo' }]);
    // It needs at least 3 transactions
    expect(winner).toBe(null);

    winner = getProbableCategory([
      { category: 'foo' },
      { category: 'foo' },
      { category: 'foo' },
    ]);
    expect(winner).toBe('foo');

    winner = getProbableCategory([
      { category: 'bar' },
      { category: 'foo' },
      { category: 'foo' },
      { category: 'foo' },
    ]);
    expect(winner).toBe('foo');

    winner = getProbableCategory([
      { category: 'bar' },
      { category: 'bar' },
      { category: 'bar' },
      { category: 'foo' },
      { category: 'foo' },
      { category: 'foo' },
    ]);
    expect(winner).toBe('bar');
  });

  test('creates rule when inserting transactions', async () => {
    await loadData();

    await expectRuleAfterInsert(
      {
        id: 'one',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'food',
      },
      null,
      0,
    );

    await expectRuleAfterInsert(
      {
        id: 'two',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'food',
      },
      null,
      0,
    );

    await expectRuleAfterInsert(
      {
        id: 'three',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'food',
      },
      'food',
    );
  });

  test('leaves existing rule alone if probable category is ambiguous', async () => {
    await loadData();

    await expectRuleAfterInsert(
      {
        id: 'one',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'food',
      },
      null,
      0,
    );

    await expectRuleAfterInsert(
      {
        id: 'two',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'beer',
      },
      null,
      0,
    );

    await expectRuleAfterInsert(
      {
        id: 'three',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'beer',
      },
      null,
      0,
    );

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'foo' }],
      actions: [{ op: 'set', field: 'category', value: 'fun' }],
    });

    // Even though the system couldn't figure out the category to set,
    // it should leave the existing rule alone
    await expectRuleAfterInsert(
      {
        id: 'four',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'bills',
      },
      'fun',
      1,
    );
  });

  test('updates an existing rule', async () => {
    await loadData();

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'foo' }],
      actions: [{ op: 'set', field: 'category', value: 'beer' }],
    });

    await expectRuleAfterInsert(
      {
        id: 'one',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'food',
      },
      'beer',
      1,
    );
    await expectRuleAfterInsert(
      {
        id: 'two',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'food',
      },
      'beer',
      1,
    );
    await expectRuleAfterInsert(
      {
        id: 'three',
        date: '2016-12-01',
        account: 'acct',
        payee: 'foo',
        category: 'food',
      },
      'food',
      1,
    );
  });

  test('works with multiple payees', async () => {
    await loadData();

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'foo' }],
      actions: [{ op: 'set', field: 'category', value: 'beer' }],
    });

    // Use a new payee, so the category should be remembered
    await expectRuleAfterInsert(
      {
        id: 'three',
        date: '2016-12-03',
        account: 'acct',
        payee: 'bar',
        category: 'fun',
      },
      'beer',
      1,
    );
    await expectRuleAfterInsert(
      {
        id: 'four',
        date: '2016-12-03',
        account: 'acct',
        payee: 'bar',
        category: 'fun',
      },
      'beer',
      1,
    );
    await expectRuleAfterInsert(
      {
        id: 'five',
        date: '2016-12-03',
        account: 'acct',
        payee: 'bar',
        category: 'fun',
      },
      'fun',
      2,
      'bar',
    );
  });

  test('does not create a rule if a "one of" rule already sets the category', async () => {
    await loadData();

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'oneOf', field: 'payee', value: ['foo', 'bar'] }],
      actions: [{ op: 'set', field: 'category', value: 'food' }],
    });

    const trans = {
      date: '2016-12-01',
      account: 'acct',
      payee: 'foo',
      category: 'food',
    };
    await db.insertTransaction({ ...trans, id: 'one' });
    await db.insertTransaction({ ...trans, id: 'two' });
    await db.insertTransaction({ ...trans, id: 'three' });
    await updateCategoryRules([{ ...trans, id: 'three' }]);

    expect(getRules().length).toBe(1);
    expect(getRules()[0].conditions[0].op).toBe('oneOf');
  });

  test('creates a rule if a "one of" rule sets a different category', async () => {
    await loadData();

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'oneOf', field: 'payee', value: ['foo', 'bar'] }],
      actions: [{ op: 'set', field: 'category', value: 'beer' }],
    });

    const trans = {
      date: '2016-12-01',
      account: 'acct',
      payee: 'foo',
      category: 'food',
    };
    await db.insertTransaction({ ...trans, id: 'one' });
    await db.insertTransaction({ ...trans, id: 'two' });
    await db.insertTransaction({ ...trans, id: 'three' });
    await updateCategoryRules([{ ...trans, id: 'three' }]);

    expect(getRules().length).toBe(2);
    expectCategoryRule(getRules()[1], 'food', 'foo');
  });

  test('updates rules correctly even if multiple rules exist', async () => {
    await loadData();

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'foo' }],
      actions: [{ op: 'set', field: 'category', value: 'unknown1' }],
    });
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'foo' }],
      actions: [{ op: 'set', field: 'category', value: 'unknown2' }],
    });
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: null }],
      actions: [{ op: 'set', field: 'category', value: 'beer' }],
    });

    let trans = {
      date: '2016-12-01',
      account: 'acct',
      payee: 'foo',
      category: 'food',
    };
    await db.insertTransaction({ ...trans, id: 'one' });
    await db.insertTransaction({ ...trans, id: 'two' });
    await db.insertTransaction({ ...trans, id: 'three' });
    await updateCategoryRules([{ ...trans, id: 'three' }]);
    expect(getRules()).toMatchSnapshot();

    trans = {
      date: '2016-12-02',
      account: 'acct',
      payee: 'foo',
      category: 'beer',
    };
    await db.insertTransaction({ ...trans, id: 'four' });
    await db.insertTransaction({ ...trans, id: 'five' });
    await db.insertTransaction({ ...trans, id: 'six' });
    await updateCategoryRules([{ ...trans, id: 'three' }]);
    expect(getRules()).toMatchSnapshot();

    const rules = getRules();
    const getPayees = cat => {
      const arr = rules
        .filter(rule => rule.actions[0].value === cat)
        .map(r => r.conditions.map(c => c.value));
      return Array.prototype.concat.apply([], arr);
    };

    // The `foo` payee has been removed from all rules and added to
    // the correct one
    expect(getPayees('unknown1')).toEqual([]);
    expect(getPayees('unknown2')).toEqual([]);
    expect(getPayees('food')).toEqual([]);
    expect(getPayees('beer')).toEqual(['foo', 'foo', null]);
  });

  test('avoids remembering categories for `null` payee', async () => {
    await loadData();

    expect(getRules().length).toBe(0);
    const trans = {
      date: '2016-12-01',
      account: 'acct',
      payee: null,
      category: 'food',
    };
    await db.insertTransaction({ ...trans, id: 'one' });
    await db.insertTransaction({ ...trans, id: 'two' });
    await db.insertTransaction({ ...trans, id: 'three' });
    await updateCategoryRules([{ ...trans, id: 'three' }]);
    expect(getRules().length).toBe(0);
  });

  test('avoids remembering categories for payees specified by the user', async () => {
    await loadData();

    expect(getRules().length).toBe(0);
    await db.insertPayee({
      id: 'supermarket_id',
      name: 'supermarket',
      learn_categories: 0,
    });

    const trans = {
      date: '2016-12-01',
      account: 'acct',
      payee: 'supermarket_id',
      category: 'food',
    };
    await db.insertTransaction({ ...trans, id: 'one' });
    await db.insertTransaction({ ...trans, id: 'two' });
    await db.insertTransaction({ ...trans, id: 'three' });
    await updateCategoryRules([{ ...trans, id: 'three' }]);
    expect(getRules().length).toBe(0);
  });

  test('adding transaction with `null` payee never changes rules', async () => {
    await loadData();

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'payee', value: 'foo' }],
      actions: [{ op: 'set', field: 'category', value: 'unknown1' }],
    });
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'oneOf', field: 'payee', value: ['foo', 'bar'] }],
      actions: [{ op: 'set', field: 'category', value: 'unknown1' }],
    });

    expect(getRules().length).toBe(2);
    const trans = {
      date: '2016-12-01',
      account: 'acct',
      payee: null,
      category: 'food',
    };
    await db.insertTransaction({ ...trans, id: 'one' });
    await db.insertTransaction({ ...trans, id: 'two' });
    await db.insertTransaction({ ...trans, id: 'three' });
    await updateCategoryRules([{ ...trans, id: 'three' }]);

    // This should not have changed the category! This is tested
    // because this was a bug when rules were released
    const rules = getRules();
    expect(rules.length).toBe(2);
    expect(rules[0].actions[0].value).toBe('unknown1');
    expect(rules[1].actions[0].value).toBe('unknown1');
  });

  test('rules are saved with internal field names', async () => {
    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [{ op: 'is', field: 'imported_payee', value: 'foo' }],
      actions: [{ op: 'set', field: 'payee', value: 'unknown1' }],
    });

    // The rule that the system sees should use the new public names
    let [rule] = getRules();
    expect(rule.conditions[0].field).toBe('imported_payee');
    expect(rule.actions[0].field).toBe('payee');

    // Internally, it should still be stored with the internal names
    // so that it's backwards compatible
    const rawRule = await db.first<db.DbRule>('SELECT * FROM rules');
    const parsedRule = {
      ...rawRule,
      conditions: JSON.parse(rawRule.conditions),
      actions: JSON.parse(rawRule.actions),
    };
    expect(parsedRule.conditions[0].field).toBe('imported_description');
    expect(parsedRule.actions[0].field).toBe('description');

    await loadRules();

    // Make sure reloading everything from the db still uses the new
    // public names
    [rule] = getRules();
    expect(rule.conditions[0].field).toBe('imported_payee');
    expect(rule.actions[0].field).toBe('payee');
  });

  test('rules with public field names are loaded correctly', async () => {
    await db.insertWithUUID('rules', {
      stage: null,
      conditions_op: 'and',
      conditions: JSON.stringify([
        { op: 'is', field: 'imported_payee', value: 'foo' },
      ]),
      actions: JSON.stringify([{ op: 'set', field: 'payee', value: 'payee1' }]),
    });

    await loadRules();

    // This rule internally has been stored with the public names.
    // Making this work now allows us to switch to it by default in
    // the future
    const rawRule = await db.first<db.DbRule>('SELECT * FROM rules');
    const parsedRule = {
      ...rawRule,
      conditions: JSON.parse(rawRule.conditions),
      actions: JSON.parse(rawRule.actions),
    };
    expect(parsedRule.conditions[0].field).toBe('imported_payee');
    expect(parsedRule.actions[0].field).toBe('payee');

    const [rule] = getRules();
    expect(rule.conditions[0].field).toBe('imported_payee');
    expect(rule.actions[0].field).toBe('payee');
  });

  // TODO: write tests for split transactions
});

// Counts prepared statements that aggregate amounts, which is what the
// running-balance query does and nothing else in `runRules` does
function countRunningBalanceQueries() {
  const rawDb = db.getDatabase() as unknown as {
    prepare: (sql: string) => unknown;
  };
  const originalPrepare = rawDb.prepare.bind(rawDb);
  let count = 0;
  rawDb.prepare = (sql: string) => {
    if (/SUM\(/i.test(sql)) {
      count++;
    }
    return originalPrepare(sql);
  };
  return () => count;
}

describe('Running balance for rules', () => {
  test('actionsReferenceBalance only flags templates and formulas that use it', () => {
    expect(
      actionsReferenceBalance([
        { options: { template: 'Balance: {{balance}}' } },
      ]),
    ).toBe(true);
    expect(
      actionsReferenceBalance([
        { options: { template: '{{add balance amount}}' } },
      ]),
    ).toBe(true);
    expect(
      actionsReferenceBalance([{ options: { formula: '=balance * 2' } }]),
    ).toBe(true);

    expect(actionsReferenceBalance([])).toBe(false);
    expect(actionsReferenceBalance([{}])).toBe(false);
    expect(
      actionsReferenceBalance([{ options: { template: 'well balanced' } }]),
    ).toBe(false);
    expect(
      actionsReferenceBalance([
        { options: { formula: '=BALANCE_OF("Savings") * 2' } },
      ]),
    ).toBe(false);
  });

  test('a template that uses the balance still sees the running balance', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    await db.insertTransaction({
      account,
      date: '2020-01-01',
      amount: 1000,
    });
    await db.insertTransaction({
      account,
      date: '2020-01-02',
      amount: 2500,
    });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [
        { op: 'contains', field: 'imported_payee', value: 'kroger' },
      ],
      actions: [
        {
          op: 'set',
          field: 'notes',
          value: '',
          options: { template: 'Balance: {{balance}}' },
        },
      ],
    });

    const queries = countRunningBalanceQueries();
    const transaction = await runRules({
      imported_payee: 'kroger',
      account,
      date: '2020-01-03',
      amount: 50,
    });

    expect(transaction.notes).toBe('Balance: 3500');
    expect(transaction).not.toHaveProperty('balance');
    expect(queries()).toBe(1);
  });

  test('a rule that uses the balance but does not match runs no query', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    await db.insertTransaction({
      account,
      date: '2020-01-01',
      amount: 1000,
    });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [
        { op: 'contains', field: 'imported_payee', value: 'walmart' },
      ],
      actions: [
        {
          op: 'set',
          field: 'notes',
          value: '',
          options: { template: 'Balance: {{balance}}' },
        },
      ],
    });

    const queries = countRunningBalanceQueries();
    const transaction = await runRules({
      imported_payee: 'kroger',
      account,
      date: '2020-01-03',
      amount: 50,
    });

    expect(transaction.notes).toBeUndefined();
    expect(queries()).toBe(0);
  });

  test('rules that do not use the balance still apply normally', async () => {
    await loadRules();
    const account = await db.insertAccount({ name: 'bank' });
    await db.insertTransaction({
      account,
      date: '2020-01-01',
      amount: 1000,
    });

    await insertRule({
      stage: null,
      conditionsOp: 'and',
      conditions: [
        { op: 'contains', field: 'imported_payee', value: 'kroger' },
      ],
      actions: [{ op: 'set', field: 'notes', value: 'plain' }],
    });

    const queries = countRunningBalanceQueries();
    const transaction = await runRules({
      imported_payee: 'kroger',
      account,
      date: '2020-01-03',
      amount: 50,
    });

    expect(transaction.notes).toBe('plain');
    expect(transaction).not.toHaveProperty('balance');
    expect(queries()).toBe(0);
  });
});

describe('applyActions transfer linking', () => {
  async function setupAccountsAndPayees() {
    await db.insertCategoryGroup({
      id: 'group1',
      name: 'Group 1',
      is_income: 0,
    });
    await db.insertCategory({
      id: 'cat1',
      name: 'Cat 1',
      cat_group: 'group1',
      is_income: 0,
    });
    await db.insertCategory({
      id: 'cat2',
      name: 'Cat 2',
      cat_group: 'group1',
      is_income: 0,
    });

    await db.insertAccount({ id: 'acct-a', name: 'Account A' });
    await db.insertAccount({ id: 'acct-b', name: 'Account B' });
    await db.insertAccount({
      id: 'acct-off',
      name: 'Off Budget',
      offbudget: 1,
    });

    const transferA = await db.insertPayee({
      name: '',
      transfer_acct: 'acct-a',
    });
    const transferB = await db.insertPayee({
      name: '',
      transfer_acct: 'acct-b',
    });
    const transferOff = await db.insertPayee({
      name: '',
      transfer_acct: 'acct-off',
    });
    const payeeA = await db.insertPayee({ name: 'a' });
    const payeeB = await db.insertPayee({ name: 'b' });

    return { transferA, transferB, transferOff, payeeA, payeeB };
  }

  test('links a single matching existing transaction instead of creating a duplicate transfer', async () => {
    const { transferA, transferB, payeeA, payeeB } =
      await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
      category: 'cat1',
      notes: 'Note A',
      cleared: true,
    });
    const txBId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
      category: 'cat2',
      notes: 'Bank B note',
      cleared: true,
      imported_id: 'bank-b-1',
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions ORDER BY account',
    );
    expect(allTx).toHaveLength(2);

    const updatedA = await db.getTransaction(txAId);
    const updatedB = await db.getTransaction(txBId);

    expect(updatedA.payee).toBe(transferB);
    expect(updatedA.transfer_id).toBe(txBId);
    expect(updatedA.category).toBeNull();
    expect(updatedA.notes).toBe('Note A');

    expect(updatedB.payee).toBe(transferA);
    expect(updatedB.transfer_id).toBe(txAId);
    expect(updatedB.category).toBeNull();
    expect(updatedB.notes).toBe('Bank B note');
    expect(updatedB.cleared).toBe(true);
    expect(updatedB.imported_id).toBe('bank-b-1');

    // Applying the opposite rule to txB afterwards does not duplicate either side
    await applyActions(
      [updatedB],
      [{ op: 'set', field: 'payee', value: transferA, type: 'id' }],
    );
    const allTxAfterSecondRule = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTxAfterSecondRule).toHaveLength(2);
  });

  test('preserves on-budget category when linking to an off-budget transaction', async () => {
    const { transferA, transferOff, payeeA, payeeB } =
      await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: -5000,
      date: '2026-01-20',
      payee: payeeB,
      category: 'cat1',
      notes: 'Transfer to savings',
    });
    const txOffId = await db.insertTransaction({
      account: 'acct-off',
      amount: 5000,
      date: '2026-01-20',
      payee: payeeA,
      notes: null,
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferOff, type: 'id' }],
    );

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTx).toHaveLength(2);

    const updatedA = await db.getTransaction(txAId);
    const updatedOff = await db.getTransaction(txOffId);

    expect(updatedA.transfer_id).toBe(txOffId);
    expect(updatedA.category).toBe('cat1');
    expect(updatedOff.transfer_id).toBe(txAId);
    expect(updatedOff.payee).toBe(transferA);
    expect(updatedOff.notes).toBe('Transfer to savings');
  });

  test('retains existing behavior when multiple matching candidates exist (ambiguous)', async () => {
    const { transferB, payeeA, payeeB } = await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
    });
    const cand1Id = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
    });
    const cand2Id = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTx).toHaveLength(4);

    const updatedA = await db.getTransaction(txAId);
    expect(updatedA.transfer_id).not.toBe(cand1Id);
    expect(updatedA.transfer_id).not.toBe(cand2Id);
    expect((await db.getTransaction(cand1Id)).transfer_id).toBeNull();
    expect((await db.getTransaction(cand2Id)).transfer_id).toBeNull();
  });

  test('does not link to a reconciled candidate', async () => {
    const { transferB, payeeA, payeeB } = await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
    });
    const reconciledId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
      reconciled: true,
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTx).toHaveLength(3);
    expect((await db.getTransaction(reconciledId)).transfer_id).toBeNull();
    expect((await db.getTransaction(reconciledId)).payee).toBe(payeeA);
  });

  test('does not link to split parent or split child candidates', async () => {
    const { transferB, payeeA, payeeB } = await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
    });
    const parentId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
      is_parent: true,
    });
    const childId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
      is_child: true,
      parent_id: parentId,
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const updatedA = await db.getTransaction(txAId);
    expect(updatedA.transfer_id).not.toBe(parentId);
    expect(updatedA.transfer_id).not.toBe(childId);
    expect((await db.getTransaction(parentId)).transfer_id).toBeNull();
    expect((await db.getTransaction(childId)).transfer_id).toBeNull();
  });

  test('does not link to a starting balance transaction', async () => {
    const { transferB, payeeA, payeeB } = await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
    });
    const startingId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
      starting_balance_flag: true,
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTx).toHaveLength(3);
    expect((await db.getTransaction(startingId)).transfer_id).toBeNull();
  });

  test('does not link when date or amount differs', async () => {
    const { transferB, payeeA, payeeB } = await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
    });
    const diffDateId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-16',
      payee: payeeA,
    });
    const diffAmountId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2499,
      date: '2026-01-15',
      payee: payeeA,
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTx).toHaveLength(4);
    expect((await db.getTransaction(diffDateId)).transfer_id).toBeNull();
    expect((await db.getTransaction(diffAmountId)).transfer_id).toBeNull();
  });

  test('does not link zero-amount transactions', async () => {
    const { transferB, payeeA, payeeB } = await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 0,
      date: '2026-01-15',
      payee: payeeB,
    });
    const txBId = await db.insertTransaction({
      account: 'acct-b',
      amount: 0,
      date: '2026-01-15',
      payee: payeeA,
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTx).toHaveLength(3);
    expect((await db.getTransaction(txBId)).transfer_id).toBeNull();
  });

  test('does not double-link when applying actions to multiple matching transactions in one batch', async () => {
    const { transferA, transferB, payeeA, payeeB } =
      await setupAccountsAndPayees();

    const txA1Id = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
    });
    const txA2Id = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
    });
    const txBId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
    });

    const txA1 = await db.getTransaction(txA1Id);
    const txA2 = await db.getTransaction(txA2Id);

    await applyActions(
      [txA1, txA2],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTx).toHaveLength(4);

    const updatedA1 = await db.getTransaction(txA1Id);
    const updatedA2 = await db.getTransaction(txA2Id);
    const updatedB = await db.getTransaction(txBId);

    expect(updatedA1.transfer_id).toBe(txBId);
    expect(updatedB.transfer_id).toBe(txA1Id);
    expect(updatedB.payee).toBe(transferA);
    expect(updatedA2.transfer_id).toBeTruthy();
    expect(updatedA2.transfer_id).not.toBe(txBId);
  });

  test('does not link to a candidate that is already linked to another transfer', async () => {
    const { transferA, transferB, payeeB } = await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
    });
    const existingBId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: transferA,
    });
    const existingAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: transferB,
      transfer_id: existingBId,
    });
    await db.updateTransaction({
      id: existingBId,
      transfer_id: existingAId,
    });

    const txA = await db.getTransaction(txAId);
    await applyActions(
      [txA],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const updatedA = await db.getTransaction(txAId);
    expect(updatedA.transfer_id).toBeTruthy();
    expect(updatedA.transfer_id).not.toBe(existingBId);
    expect((await db.getTransaction(existingBId)).transfer_id).toBe(
      existingAId,
    );
    expect((await db.getTransaction(existingAId)).transfer_id).toBe(
      existingBId,
    );
  });

  test('does not link a split child source transaction to an existing candidate', async () => {
    const { transferB, payeeA, payeeB } = await setupAccountsAndPayees();

    const parentId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
      is_parent: true,
    });
    const childId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
      is_child: true,
      parent_id: parentId,
    });
    const candId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
    });

    const child = await db.getTransaction(childId);
    await applyActions(
      [child],
      [{ op: 'set', field: 'payee', value: transferB, type: 'id' }],
    );

    const updatedChild = await db.getTransaction(childId);
    expect(updatedChild.transfer_id).toBeTruthy();
    expect(updatedChild.transfer_id).not.toBe(candId);
    expect((await db.getTransaction(candId)).transfer_id).toBeNull();
  });

  test('links cleanly when both sides are updated to transfer to each other in one batch', async () => {
    const { transferA, transferB, payeeA, payeeB } =
      await setupAccountsAndPayees();

    const txAId = await db.insertTransaction({
      account: 'acct-a',
      amount: 2500,
      date: '2026-01-15',
      payee: payeeB,
      notes: 'Note A',
    });
    const txBId = await db.insertTransaction({
      account: 'acct-b',
      amount: -2500,
      date: '2026-01-15',
      payee: payeeA,
      notes: 'Note B',
    });

    const { batchUpdateTransactions } = await import('./index');
    await batchUpdateTransactions({
      updated: [
        { id: txAId, payee: transferB },
        { id: txBId, payee: transferA },
      ],
      linkExistingTransfers: true,
    });

    const allTx = await db.all<db.DbViewTransaction>(
      'SELECT * FROM v_transactions',
    );
    expect(allTx).toHaveLength(2);

    const updatedA = await db.getTransaction(txAId);
    const updatedB = await db.getTransaction(txBId);
    expect(updatedA.transfer_id).toBe(txBId);
    expect(updatedA.payee).toBe(transferB);
    expect(updatedA.notes).toBe('Note A');
    expect(updatedB.transfer_id).toBe(txAId);
    expect(updatedB.payee).toBe(transferA);
    expect(updatedB.notes).toBe('Note B');
  });
});
