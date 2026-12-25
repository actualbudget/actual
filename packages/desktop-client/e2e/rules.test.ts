import type { Page } from '@playwright/test';

import { addE2EInitScripts, expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import { EditRuleModal } from './page-models/edit-rule-modal';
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

  test('previews and reopens a rule with imported merchant and amount conditions', async () => {
    const account = await navigation.createAccount({
      name: 'Merchant rule test',
      offBudget: false,
      balance: 0,
    });
    await account.waitFor();
    const fileChooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await (
      await fileChooser
    ).setFiles({
      name: 'merchant-rule.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        [
          'Date,Payee,Notes,Category,Amount',
          '2024-06-11,Riverbend Market,,,-37.42',
          '2024-06-12,Riverbend Bulk,,,-120.00',
          '2024-06-13,Northpoint Pantry,,,-39.00',
        ].join('\n'),
      ),
    });
    await page.getByRole('button', { name: 'Import 3 transactions' }).click();
    await expect(
      account.transactionTableRow.filter({ hasText: 'Riverbend Market' }),
    ).toBeVisible();

    rulesPage = await navigation.goToRulesPage();
    const editor = await rulesPage.createNewRule();
    await editor.fill({
      conditions: [
        { field: 'imported payee', op: 'contains', value: 'Riverbend' },
      ],
      actions: [{ field: 'category', value: 'General' }],
    });
    const merchant = editor.conditionList.getByLabel('imported payee', {
      exact: true,
    });
    await expect(merchant).toHaveValue('Riverbend');
    const merchantRow = await editor.getRow(editor.conditionList, 0);
    await merchantRow.getByRole('button', { name: 'Add entry' }).click();
    const range = await editor.getRow(editor.conditionList, 1);
    await editor.selectField(range, 'amount');

    async function expectMatchingPreview(modal: EditRuleModal) {
      const preview = modal.locator.getByTestId('table');
      await expect(
        preview.getByText('Riverbend Market', { exact: true }).first(),
      ).toBeVisible();
      await expect(
        preview.getByText('Riverbend Bulk', { exact: true }),
      ).toHaveCount(0);
      await expect(
        preview.getByText('Northpoint Pantry', { exact: true }),
      ).toHaveCount(0);
    }

    const amount = range.getByLabel('amount', { exact: true });
    await amount.click();
    await amount.fill('37.42');
    await amount.blur();
    await expect(amount).toHaveValue('37.42');
    await expectMatchingPreview(editor);

    await editor.selectOp(range, 'is between');
    const from = range.getByLabel('From', { exact: true });
    const to = range.getByLabel('To', { exact: true });
    await from.click();
    await from.fill('80.25');
    await from.blur();
    await expect(from).toHaveValue('80.25');
    await to.click();
    await to.fill('10.15');
    await to.blur();
    await expect(to).toHaveValue('10.15');
    await expectMatchingPreview(editor);
    await editor.save();
    await expect(editor.locator).toBeHidden();
    await page.reload();

    await rulesPage.searchFor('Riverbend');
    await expect(rulesPage.getNthRule(0).conditions).toContainText([
      'imported payee contains Riverbend',
      'amount is between',
    ]);
    await rulesPage.rightClickNthRule(0);
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Edit', exact: true })
      .click();
    const reopened = new EditRuleModal(page.getByTestId('edit-rule-modal'));
    await expect(
      reopened.conditionList.getByLabel('imported payee', { exact: true }),
    ).toHaveValue('Riverbend');
    await expect(
      reopened.conditionList.getByLabel('From', { exact: true }),
    ).toHaveValue('80.25');
    await expect(
      reopened.conditionList.getByLabel('To', { exact: true }),
    ).toHaveValue('10.15');
    await expectMatchingPreview(reopened);

    const matchingTransaction = reopened.locator
      .getByTestId('table')
      .getByTestId('row')
      .filter({ hasText: 'Riverbend Market' });
    await matchingTransaction.getByTestId('select').click();
    await reopened.locator
      .getByRole('button', { name: 'Apply actions (1)', exact: true })
      .click();
    await expect(
      matchingTransaction.getByText('General', { exact: true }),
    ).toBeVisible();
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

  test('right clicking a rule opens context menu', async () => {
    await rulesPage.searchFor('Fast Internet');
    await rulesPage.rightClickNthRule(0);
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Edit' })).toBeVisible();
  });
});

test.describe('Rule editor loading failure', () => {
  test.use({ serviceWorkers: 'block' });

  test('keeps unsaved rule edits when the Texaryn editor fails to load', async ({
    page,
  }) => {
    const texarynModule =
      /\/TexarynConditionValue\.(?:tsx|[^/]+\.chunk\.js)(?:\?.*)?$/;
    const failDownload = Promise.withResolvers<void>();
    let downloadBlocked = false;
    await page.route(texarynModule, async route => {
      await failDownload.promise;
      await route.abort();
      downloadBlocked = true;
    });

    await addE2EInitScripts(page);
    await page.goto('/');
    await new ConfigurationPage(page).createTestFile();
    const rulesPage = await new Navigation(page).goToRulesPage();
    const editor = await rulesPage.createNewRule();
    await editor.fill({
      conditions: [{ field: 'notes', op: 'contains', value: 'Tea supplies' }],
      actions: [{ field: 'notes', value: 'Household purchase' }],
    });

    const notesRow = await editor.getRow(editor.conditionList, 0);
    await notesRow.getByRole('button', { name: 'Add entry' }).click();
    const amountRow = await editor.getRow(editor.conditionList, 1);
    await editor.selectField(amountRow, 'amount');
    const amount = amountRow.getByRole('textbox');
    let loadingInput;
    try {
      await expect(amount).toHaveValue('0.00');
      loadingInput = await amount.elementHandle();
    } finally {
      failDownload.resolve();
    }

    await expect.poll(() => downloadBlocked).toBe(true);
    await loadingInput.waitForElementState('hidden');
    await expect(notesRow.getByRole('textbox')).toHaveValue('Tea supplies');
    await expect(editor.actionList.getByRole('textbox')).toHaveValue(
      'Household purchase',
    );

    await amount.click();
    await amount.fill('37.42');
    await amount.blur();
    await expect(amount).toHaveValue('37.42');
    await editor.save();

    await expect(editor.locator).toBeHidden();
    await rulesPage.searchFor('Tea supplies');
    const rule = rulesPage.getNthRule(0);
    await expect(rule.conditions).toContainText([
      'notes contains Tea supplies',
      /amount is .*37\.42/,
    ]);
    await expect(rule.actions).toHaveText(['set notes to Household purchase']);
  });
});
