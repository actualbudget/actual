import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';
import type { RulesPage } from './page-models/rules-page';

test.describe('Rules', () => {
  let page: Page;
  let navigation: Navigation;
  let rulesPage: RulesPage;
  let configurationPage: ConfigurationPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    navigation = new Navigation(page);
    configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    await configurationPage.createTestFile();

    rulesPage = await navigation.goToRulesPage();
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('deletes the selected rules', async () => {
    const editRuleModal = await rulesPage.createNewRule();
    await editRuleModal.fill({
      conditions: [{ field: 'payee', op: 'is', value: 'Kroger' }],
      actions: [{ field: 'category', value: 'General' }],
    });
    await editRuleModal.save();

    const rows = page.getByTestId('table').getByTestId('row');
    const rule = rulesPage.getNthRule(0);
    await expect(rule.conditions).toHaveText(['payee is Kroger']);
    const count = await rows.count();

    const selectButton = page.getByTestId('selected-rules-select-button');
    await expect(async () => {
      await rows.nth(0).getByTestId('select').click();
      await expect(selectButton).toBeVisible({ timeout: 1000 });
    }).toPass();
    await selectButton.click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();

    await expect(rows).toHaveCount(count - 1);
    await expect(page.getByText('payee is Kroger')).toHaveCount(0);
  });

  test('checks the page visuals', async () => {
    await rulesPage.searchFor('Dominion');
    await expect(page).toMatchThemeScreenshots();
  });

  test('creates a rule and makes sure it is applied when creating a transaction', async () => {
    await rulesPage.searchFor('Fast Internet');
    const editRuleModal = await rulesPage.createNewRule();
    await editRuleModal.fill({
      conditions: [
        {
          field: 'payee',
          op: 'is',
          value: 'Fast Internet',
        },
      ],
      actions: [
        {
          field: 'category',
          value: 'General',
        },
      ],
    });
    await editRuleModal.save();

    const rule = rulesPage.getNthRule(0);
    await expect(rule.conditions).toHaveText(['payee is Fast Internet']);
    await expect(rule.actions).toHaveText(['set category to General']);
    await expect(page).toMatchThemeScreenshots();

    const accountPage = await navigation.goToAccountPage('HSBC');

    await accountPage.createSingleTransaction({
      payee: 'Fast Internet',
      debit: '12.34',
    });

    const transaction = accountPage.getNthTransaction(0);
    await expect(transaction.payee).toHaveText('Fast Internet');
    await expect(transaction.category).toHaveText('General');
    await expect(transaction.debit).toHaveText('12.34');
    await expect(page).toMatchThemeScreenshots();
  });

  test('creates a rule with a date range condition', async () => {
    const editRuleModal = await rulesPage.createNewRule();

    const row = await editRuleModal.getRow(editRuleModal.conditionList, 0);
    await editRuleModal.selectField(row, 'date');
    await editRuleModal.selectOp(row, 'is between');

    // Each bound is committed on blur
    const bounds = row.getByRole('textbox');
    await bounds.nth(0).fill('01/01/2020');
    await bounds.nth(0).blur();
    await bounds.nth(1).fill('01/31/2020');
    await bounds.nth(1).blur();

    await editRuleModal.fill({
      actions: [
        {
          field: 'category',
          value: 'General',
        },
      ],
    });
    await editRuleModal.save();

    const rule = rulesPage.getNthRule(0);
    await expect(rule.conditions).toHaveText([
      'date is between 01/01/2020 and 01/31/2020',
    ]);
    await expect(rule.actions).toHaveText(['set category to General']);
  });

  test('creates a split transaction rule and makes sure it is applied when creating a transaction', async () => {
    const editRuleModal = await rulesPage.createNewRule();
    await editRuleModal.fill({
      conditions: [
        {
          field: 'payee',
          op: 'is',
          value: 'Ikea',
        },
      ],
      actions: [
        {
          op: 'set',
          field: 'notes',
          value: 'food / entertainment',
        },
      ],
      splits: [
        [
          {
            field: 'a fixed percent of the remainder',
            value: '90',
          },
          {
            field: 'category',
            value: 'Entertainment',
          },
        ],
        [
          {
            field: 'an equal portion of the remainder',
          },
          {
            field: 'category',
            value: 'Food',
          },
        ],
      ],
    });
    await editRuleModal.save();

    const accountPage = await navigation.goToAccountPage(
      'Capital One Checking',
    );

    await accountPage.createSingleTransaction({
      debit: '100.00',
      payee: 'Ikea',
    });

    const transaction = accountPage.getNthTransaction(0);
    await expect(transaction.payee).toHaveText('Ikea');
    await expect(transaction.notes).toHaveText('food / entertainment');
    await expect(transaction.category).toHaveText('Split');
    await expect(transaction.debit).toHaveText('100.00');
    await expect(page).toMatchThemeScreenshots();

    const firstSplitTransaction = accountPage.getNthTransaction(1);
    await expect(firstSplitTransaction.payee).toHaveText('Ikea');
    await expect(firstSplitTransaction.debit).toHaveText('90.00');
    await expect(firstSplitTransaction.category).toHaveText('Entertainment');

    const secondSplitTransaction = accountPage.getNthTransaction(2);
    await expect(secondSplitTransaction.payee).toHaveText('Ikea');
    await expect(secondSplitTransaction.debit).toHaveText('10.00');
    await expect(secondSplitTransaction.category).toHaveText('Food');
  });

  test('previews an existing split as the transaction a split rule applies to', async () => {
    const accountPage = await navigation.goToAccountPage('Ally Savings');
    await accountPage.createSplitTransaction([
      { payee: 'Kroger', notes: 'split-preview', debit: '333.33' },
      { category: 'General', debit: '222.22' },
      { debit: '111.11' },
    ]);

    rulesPage = await navigation.goToRulesPage();
    const editRuleModal = await rulesPage.createNewRule();
    await editRuleModal.fill({
      conditions: [{ field: 'notes', op: 'contains', value: 'split-preview' }],
      actions: [{ op: 'set', field: 'notes', value: 'split-preview applied' }],
      splits: [[{ field: 'an equal portion of the remainder' }]],
    });

    const previewRows = editRuleModal.locator
      .getByTestId('table')
      .getByTestId('row')
      .filter({ hasText: 'split-preview' });
    await expect(previewRows).toHaveCount(1);
    await expect(previewRows).toContainText('333.33');

    await previewRows.getByTestId('select').click();
    await editRuleModal.locator
      .getByRole('button', { name: 'Apply actions (1)' })
      .click();
    await expect(previewRows).toContainText('split-preview applied');
    await editRuleModal.cancel();

    await navigation.goToAccountPage('Ally Savings');
    await expect(accountPage.getNthTransaction(0).debit).toHaveText('333.33');
    await expect(accountPage.getNthTransaction(1).debit).toHaveText('222.22');
    await expect(accountPage.getNthTransaction(2).debit).toHaveText('111.11');
  });

  test('previews a matching split parent instead of its children', async () => {
    const accountPage = await navigation.goToAccountPage('Ally Savings');
    await accountPage.createSplitTransaction([
      { payee: 'Kroger', notes: 'on-parent', debit: '333.33' },
      { notes: 'on-parent on-child', debit: '222.22' },
      { debit: '111.11' },
    ]);

    rulesPage = await navigation.goToRulesPage();
    const editRuleModal = await rulesPage.createNewRule();
    const previewRows = editRuleModal.locator
      .getByTestId('table')
      .getByTestId('row')
      .filter({ hasText: /333\.33|222\.22/ });

    await editRuleModal.fill({
      conditions: [{ field: 'notes', op: 'contains', value: 'on-parent' }],
    });
    await expect(previewRows).toHaveCount(1);
    await expect(previewRows).toContainText('333.33');

    // Only a child matches, so that child is what the rule applies to
    await editRuleModal.fill({
      conditions: [{ field: 'notes', op: 'contains', value: 'on-child' }],
    });
    await expect(previewRows).toContainText('222.22');
    await expect(previewRows).toHaveCount(1);
  });

  test('right clicking a rule opens context menu', async () => {
    await rulesPage.searchFor('Fast Internet');
    await rulesPage.rightClickNthRule(0);
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Edit' })).toBeVisible();
  });
});
