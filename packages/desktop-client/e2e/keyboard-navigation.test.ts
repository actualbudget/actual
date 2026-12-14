// Keyboard cases that need a real browser: popups, the date picker and rows
// created by the server. Single-cell Escape rules are unit-tested in
// TransactionsTable.test.tsx.

import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import type { BudgetPage } from './page-models/budget-page';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

test.describe('Keyboard navigation', () => {
  test.describe('Budget grid', () => {
    let page: Page;
    let budgetPage: BudgetPage;

    test.beforeEach(async ({ browser }) => {
      page = await browser.newPage();
      const configurationPage = new ConfigurationPage(page);
      await page.goto('/');
      budgetPage = await configurationPage.createTestFile();
      await budgetPage.waitFor();
      await page.mouse.move(0, 0);
    });

    test.afterEach(async () => {
      await page?.close();
    });

    // The budget grid keeps master's behaviour: Escape reverts the draft but
    // stays in the cell
    test('escape on a cell with an existing value reverts the typed value', async () => {
      const firstCategoryRow = budgetPage.budgetTable.getByTestId('row').nth(1);
      const budgetCell = firstCategoryRow.getByTestId('budget').first();

      // Commit an initial value of 400 via Enter.
      await budgetCell.click();
      await expect(budgetCell.locator('input')).toBeVisible();
      await page.keyboard.type('400');
      await page.keyboard.press('Enter');
      await expect(budgetCell.locator('input')).toBeHidden();
      await expect(budgetCell).toContainText('400');
      const committedText = await budgetCell.textContent();

      // Re-open the cell, type something else, press Escape: value
      // should stay at 400.
      await budgetCell.click();
      const input = budgetCell.locator('input');
      await expect(input).toBeVisible();

      await page.keyboard.type('123');
      await page.keyboard.press('Escape');

      await expect(input).toBeVisible();
      await expect(input).not.toHaveValue('123');
      await page.keyboard.press('Enter');
      await expect(input).toBeHidden();
      expect(await budgetCell.textContent()).toBe(committedText);

      // Canceling must leave the next edit usable too.
      await budgetCell.click();
      await expect(input).toBeVisible();
      await page.keyboard.type('450');
      await page.keyboard.press('Enter');
      await expect(budgetCell).toContainText('450');
    });
  });

  test.describe('Transactions table', () => {
    let page: Page;
    let navigation: Navigation;

    test.beforeEach(async ({ browser }) => {
      page = await browser.newPage();
      navigation = new Navigation(page);
      const configurationPage = new ConfigurationPage(page);
      await page.goto('/');
      const budgetPage = await configurationPage.createTestFile();
      await budgetPage.waitFor();
      await page.mouse.move(0, 0);
    });

    test.afterEach(async () => {
      await page?.close();
    });

    // The new line is created by the backend, so it reaches the table after
    // its edit has started
    test('new split lines open for editing', async () => {
      const accountPage = await navigation.createAccount({
        name: 'Splitting',
        offBudget: false,
        balance: 100,
      });
      await accountPage.getNthTransaction(0).category.click();
      await page.getByTestId('split-transaction-button').click();
      const splitLine = accountPage.getNthTransaction(1).category;
      await expect(splitLine.locator('input')).toBeFocused();

      const lineCount = await accountPage.transactionTableRow.count();
      await page.getByRole('button', { name: 'Add Split' }).click();
      const addedLine = accountPage.getNthTransaction(lineCount).category;
      await expect(addedLine.locator('input')).toBeFocused();
      await page.keyboard.type('Food');
      await expect(addedLine.locator('input')).toHaveValue('Food');
    });

    test('escape peels off 3 layers for popovers: popup first, then edit mode, then selection', async () => {
      const accountPage = await navigation.createAccount({
        name: 'Test Popover Layered',
        offBudget: false,
        balance: 100,
      });

      await accountPage.createSingleTransaction({
        payee: 'Snack',
        notes: 'x',
        debit: '3.00',
      });

      // Wait for the new transaction row to be in the list before selecting,
      // so the selection sticks and the select button appears reliably.
      await expect(accountPage.getNthTransaction(0).payee).toBeVisible();

      await accountPage.selectNthTransaction(0);
      await expect(accountPage.selectButton).toBeVisible();

      const transaction = accountPage.getNthTransaction(1);
      await transaction.category.click();
      const input = transaction.category.locator('input');
      await expect(input).toBeVisible();

      await page.keyboard.type('typed but not saved');
      await page.keyboard.press('Escape');

      // First Escape: popup closed, input remains visible.
      await expect(page.getByTestId('autocomplete')).toBeHidden();
      await expect(input).toBeVisible();
      await expect(accountPage.selectButton).toBeVisible();

      // Second Escape: edit mode closed.
      await page.keyboard.press('Escape');
      await expect(input).toBeHidden();
      await expect(accountPage.selectButton).toBeVisible();
      await expect(transaction.category).toHaveText('Starting Balances');

      // Third Escape: selection cleared.
      await page.keyboard.press('Escape');
      await expect(accountPage.selectButton).toBeHidden();
    });

    test('escape peels off 3 layers for tag popovers: popup first, then edit mode, then selection', async () => {
      const accountPage = await navigation.createAccount({
        name: 'Test Tag Popover Layered',
        offBudget: false,
        balance: 100,
      });

      await accountPage.createSingleTransaction({
        payee: 'Snack',
        notes: '#my_existing_tag',
        debit: '3.00',
      });

      await accountPage.selectNthTransaction(0);
      await expect(accountPage.selectButton).toBeVisible();

      // Click the first transaction's notes
      const transaction = accountPage.getNthTransaction(1);
      await transaction.notes.click();
      const input = transaction.notes.locator('input');
      await expect(input).toBeVisible();

      // Type `#my` to trigger the popup
      await page.keyboard.type('#my');
      await page.keyboard.press('Escape');

      // First Escape: popup closed, input remains visible in edit mode.
      await expect(input).toBeVisible();
      await expect(accountPage.selectButton).toBeVisible();

      // Second Escape: edit mode closed, text reverted.
      await page.keyboard.press('Escape');
      await expect(input).toBeHidden();
      await expect(accountPage.selectButton).toBeVisible();
      await expect(transaction.notes).toHaveText('');

      // Third Escape: selection cleared.
      await page.keyboard.press('Escape');
      await expect(accountPage.selectButton).toBeHidden();
    });

    for (const previousAction of ['cancel', 'leave unchanged']) {
      test(`calendar selection saves after reopening following ${previousAction}`, async () => {
        const accountPage = await navigation.createAccount({
          name: `Calendar after ${previousAction}`,
          offBudget: false,
          balance: 100,
        });
        const transaction = accountPage.getNthTransaction(0);
        const dateCell = transaction.date;
        const originalDate = await dateCell.textContent();
        await dateCell.click();
        await expect(dateCell.locator('input')).toBeVisible();
        if (previousAction === 'cancel') {
          await page.keyboard.press('Escape');
          await expect(page.getByTestId('date-select-tooltip')).toBeHidden();
          await page.keyboard.press('Escape');
        } else {
          await transaction.notes.click();
        }
        await expect(dateCell.locator('input')).toBeHidden();
        await dateCell.click();
        const calendar = page.locator('[data-date-picker]');
        await expect(calendar).toBeVisible();
        // The fixture's starting balance is January 1; choose January 2.
        const originalInput = await dateCell.locator('input').inputValue();
        const selectedDate = originalInput.replace('01/01/', '01/02/');
        expect(selectedDate).not.toBe(originalDate);
        await calendar.getByRole('button', { name: /January 2,/ }).click();
        await transaction.notes.click();
        await expect(dateCell).toHaveText(selectedDate);
      });
    }
  });
});
