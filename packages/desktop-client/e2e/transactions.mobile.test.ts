import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import { MobileNavigation } from './page-models/mobile-navigation';

test.describe('Mobile Transactions', () => {
  let page: Page;
  let navigation: MobileNavigation;
  let configurationPage: ConfigurationPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    navigation = new MobileNavigation(page);
    configurationPage = new ConfigurationPage(page);

    await page.setViewportSize({
      width: 350,
      height: 600,
    });
    await page.goto('/');
    await configurationPage.createTestFile();
  });

  test.afterEach(async () => {
    await page?.close();
  });

  async function startInstallmentPurchase() {
    const accountsPage = await navigation.goToAccountsPage();
    const accountPage = await accountsPage.openNthAccount(1);
    await expect(accountPage.heading).toHaveText('Ally Savings');
    await expect(accountPage.balance).toHaveText('7,653.00');

    const entry = await accountPage.clickCreateTransaction();
    await entry.fillAmount('24.68');
    await entry.header.click();
    await entry.fillField(page.getByTestId('payee-field'), 'Kroger');
    await entry.fillField(page.getByTestId('category-field'), 'Clothing');
    await page.getByTestId('installments-button').click();
    return { accountPage, entry };
  }

  test('posts only the installment due today and schedules the rest', async () => {
    const { accountPage } = await startInstallmentPurchase();
    // The Playwright clock is pinned to January 1, 2017.
    await page.getByLabel('Number of installments').fill('2');
    await page.getByText('This month', { exact: true }).click();
    await page.getByLabel('Day of month').fill('1');
    await page.getByRole('heading', { name: 'Pay in installments' }).click();
    await expect(page.getByRole('dialog')).toMatchThemeScreenshots();
    await page.getByRole('button', { name: 'Create installments' }).click();

    await expect(accountPage.balance).toHaveText('7,640.66');
    const charge = accountPage.transactions.filter({ hasText: '-12.34' });
    await expect(charge).toContainText('Kroger');
    await expect(charge).toContainText('Clothing');

    await page.getByRole('button', { name: 'Back', exact: true }).click();
    const schedules = await navigation.goToSchedulesPage();
    await schedules.searchFor('Kroger');
    const next = schedules.getAllSchedules().filter({ hasText: '02/01/2017' });
    await expect(next).toContainText('Ally Savings');
    await expect(next).toContainText('12.34');
  });

  test('keeps the draft on cancel and can start installments next month', async () => {
    const { accountPage, entry } = await startInstallmentPurchase();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(entry.amountField).toHaveValue('24.68');
    await expect(page.getByTestId('category-field')).toContainText('Clothing');

    await page.getByTestId('installments-button').click();
    await page.getByLabel('Number of installments').fill('2');
    await page.getByText('Next month', { exact: true }).click();
    await page.getByLabel('Day of month').fill('15');
    await page.getByRole('button', { name: 'Create installments' }).click();

    await expect(accountPage.balance).toHaveText('7,653.00');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    const schedules = await navigation.goToSchedulesPage();
    await schedules.searchFor('Kroger');
    const next = schedules.getAllSchedules().filter({ hasText: '02/15/2017' });
    await expect(next).toContainText('12.34');
  });

  test('creates a transaction via footer button', async () => {
    const transactionEntryPage = await navigation.goToTransactionEntryPage();
    await expect(page).toMatchThemeScreenshots();

    await expect(transactionEntryPage.header).toHaveText('New Transaction');

    await transactionEntryPage.fillAmount('12.34');
    // Click anywhere to cancel active edit.
    await transactionEntryPage.header.click();
    await transactionEntryPage.fillField(
      page.getByTestId('payee-field'),
      'Kroger',
    );
    await transactionEntryPage.fillField(
      page.getByTestId('category-field'),
      'Clothing',
    );
    await transactionEntryPage.fillField(
      page.getByTestId('account-field'),
      'Ally Savings',
    );
    await expect(page).toMatchThemeScreenshots();

    await transactionEntryPage.createTransaction();
    await expect(page.getByLabel('Transaction list')).toHaveCount(0);
    await expect(page).toMatchThemeScreenshots();
  });

  test('prefills a new transaction with URL search params', async () => {
    const transactionEntryPage = await navigation.goToTransactionEntryPage();
    await page.goto(
      transactionEntryPage.page.url() +
        '?category=Food&amount=23.42&account=HSBC&date=2025-10-31&cleared=true&payee=Kroger&notes=just+a+note',
    );
    await expect(page.getByTestId('transaction-form'))
      .toMatchAriaSnapshot(`- text: Amount -
- textbox: "23.42"
- button "Apply"
- text: Payee
- button "Kroger" [disabled]
- text: Category
- button "Food" [disabled]
- button "Split" [disabled]:
  - img
  - text: Split
- text: Account
- button "HSBC" [disabled]
- text: Date
- textbox [disabled]: 2025-10-31
- text: Cleared
- checkbox [checked]
- text: Notes
- textbox [disabled]: just a note`);
  });

  test('removes the payee from a new transaction', async () => {
    const accountsPage = await navigation.goToAccountsPage();
    const accountPage = await accountsPage.openNthAccount(2);
    const transactionEntryPage = await accountPage.clickCreateTransaction();

    await transactionEntryPage.fillAmount('12.34');
    // Click anywhere to cancel active edit.
    await transactionEntryPage.header.click();
    await transactionEntryPage.fillField(
      page.getByTestId('payee-field'),
      'Kroger',
    );
    await expect(page.getByTestId('payee-field')).toContainText('Kroger');

    // Reopen the payee selector and clear it with the "No payee" option.
    await page.getByTestId('payee-field').click();
    await page.getByRole('button', { name: 'No payee' }).click();
    await expect(page.getByTestId('payee-field')).not.toContainText('Kroger');

    await transactionEntryPage.fillField(
      page.getByTestId('category-field'),
      'Clothing',
    );
    await transactionEntryPage.createTransaction();

    await expect(accountPage.transactions.nth(0)).toHaveText(
      '(No payee)Clothing-12.34',
    );
  });

  test('creates a transaction from `/accounts/:id` page', async () => {
    const accountsPage = await navigation.goToAccountsPage();
    const accountPage = await accountsPage.openNthAccount(2);
    const transactionEntryPage = await accountPage.clickCreateTransaction();

    await expect(transactionEntryPage.header).toHaveText('New Transaction');
    await expect(page).toMatchThemeScreenshots();

    await transactionEntryPage.fillAmount('12.34');
    // Click anywhere to cancel active edit.
    await transactionEntryPage.header.click();
    await transactionEntryPage.fillField(
      page.getByTestId('payee-field'),
      'Kroger',
    );
    await transactionEntryPage.fillField(
      page.getByTestId('category-field'),
      'Clothing',
    );

    await transactionEntryPage.createTransaction();

    await expect(accountPage.transactions.nth(0)).toHaveText(
      'KrogerClothing-12.34',
    );
  });

  test('saves a new transaction after deleting one of its splits', async () => {
    const accountsPage = await navigation.goToAccountsPage();
    const accountPage = await accountsPage.openNthAccount(2);
    const transactionEntryPage = await accountPage.clickCreateTransaction();

    await transactionEntryPage.fillAmount('12.34');
    // Click anywhere to cancel active edit.
    await transactionEntryPage.header.click();

    await page.getByRole('button', { name: 'Split', exact: true }).click();
    const firstSplitAmount = transactionEntryPage.amountField.nth(1);
    await firstSplitAmount.click();
    await firstSplitAmount.fill('12.34');
    await transactionEntryPage.header.click();

    await page.getByRole('button', { name: 'Delete split' }).last().click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();

    await transactionEntryPage.createTransaction();

    // The list can miss a new transaction until it is reloaded (#10044), so
    // wait for the save to reach the balance and then reload.
    await expect(accountPage.balance).toHaveText('5,252.66');
    await page.reload();

    const newTransaction = accountPage.transactions.nth(0);
    await expect(newTransaction).toHaveText('Split (no payee)Split-12.34');

    await newTransaction.click();
    await expect(
      page.getByRole('button', { name: 'Delete split' }),
    ).toHaveCount(1);
  });

  test('creates an uncategorized transaction from `/categories/uncategorized` page', async () => {
    // Create uncategorized transaction
    let transactionEntryPage = await navigation.goToTransactionEntryPage();
    await transactionEntryPage.fillAmount('12.35');
    // Click anywhere to cancel active edit.
    await transactionEntryPage.header.click();
    await transactionEntryPage.fillField(
      page.getByTestId('account-field'),
      'Ally Savings',
    );
    await transactionEntryPage.createTransaction();

    const uncategorizedPage = await navigation.goToUncategorizedPage();
    transactionEntryPage = await uncategorizedPage.clickCreateTransaction();

    await expect(transactionEntryPage.header).toHaveText('New Transaction');

    await transactionEntryPage.fillAmount('12.34');
    // Click anywhere to cancel active edit.
    await transactionEntryPage.header.click();
    await transactionEntryPage.fillField(
      page.getByTestId('payee-field'),
      'Kroger',
    );

    await transactionEntryPage.createTransaction();

    await expect(uncategorizedPage.transactions.nth(0)).toHaveText(
      'KrogerUncategorized-12.34',
    );
    await expect(page).toMatchThemeScreenshots();
  });

  test('creates a categorized transaction from `/categories/uncategorized` page', async () => {
    // Create uncategorized transaction
    let transactionEntryPage = await navigation.goToTransactionEntryPage();
    await transactionEntryPage.fillAmount('12.35');
    // Click anywhere to cancel active edit.
    await transactionEntryPage.header.click();
    await transactionEntryPage.fillField(
      page.getByTestId('account-field'),
      'Ally Savings',
    );
    await transactionEntryPage.createTransaction();

    const uncategorizedPage = await navigation.goToUncategorizedPage();
    transactionEntryPage = await uncategorizedPage.clickCreateTransaction();

    await expect(transactionEntryPage.header).toHaveText('New Transaction');

    await transactionEntryPage.fillAmount('12.34');
    // Click anywhere to cancel active edit.
    await transactionEntryPage.header.click();
    await transactionEntryPage.fillField(
      page.getByTestId('payee-field'),
      'Kroger',
    );
    await transactionEntryPage.fillField(
      page.getByTestId('category-field'),
      'Clothing',
    );

    await transactionEntryPage.createTransaction();

    await expect(uncategorizedPage.transactions.nth(0)).toHaveText(
      '(No payee)Uncategorized-12.35',
    );
    await expect(page).toMatchThemeScreenshots();
  });

  test('learns a category rule from new transactions', async () => {
    for (const amount of ['1.00', '2.00', '3.00']) {
      const transactionEntryPage = await navigation.goToTransactionEntryPage();
      await transactionEntryPage.fillAmount(amount);
      // Click anywhere to cancel active edit.
      await transactionEntryPage.header.click();
      await transactionEntryPage.fillField(
        page.getByTestId('payee-field'),
        'Learned Payee',
      );
      await transactionEntryPage.fillField(
        page.getByTestId('category-field'),
        'Clothing',
      );
      await transactionEntryPage.fillField(
        page.getByTestId('account-field'),
        'Ally Savings',
      );
      await transactionEntryPage.createTransaction();
    }

    // The last save is not awaited and the rules page loads rules only on
    // mount, so reload the page until the learned rule shows.
    const rulesPage = await navigation.goToRulesPage();
    await expect(async () => {
      await page.reload();
      await rulesPage.searchFor('Learned Payee');
      await expect(rulesPage.getAllRules()).toHaveCount(1, { timeout: 1000 });
    }).toPass();
    await expect(rulesPage.getNthRule(0)).toContainText('Clothing');
  });
});
