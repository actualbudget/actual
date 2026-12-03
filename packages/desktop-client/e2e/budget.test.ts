import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import type { BudgetPage } from './page-models/budget-page';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

test.describe('Budget', () => {
  let page: Page;
  let configurationPage: ConfigurationPage;
  let budgetPage: BudgetPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    budgetPage = await configurationPage.createTestFile();

    // Move mouse to corner of the screen;
    // sometimes the mouse hovers on a budget element thus rendering an input box
    // and this breaks screenshot tests
    await page.mouse.move(0, 0);
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('renders the summary information: available funds, overspent, budgeted and for next month', async () => {
    const summary = budgetPage.budgetSummary.first();

    await expect(summary.getByText('Available funds')).toBeVisible({
      timeout: 10000,
    });
    await expect(summary.getByText(/^Overspent in /)).toBeVisible();
    await expect(summary.getByText('Budgeted')).toBeVisible();
    await expect(summary.getByText('For next month')).toBeVisible();
    await expect(page).toMatchThemeScreenshots();
  });

  test('transfer funds to another category', async () => {
    const currentFundsA = await budgetPage.getBalanceForRow(1);
    const currentFundsB = await budgetPage.getBalanceForRow(2);

    await budgetPage.transferAllBalance(1, 2);

    await expect
      .poll(() => budgetPage.getBalanceForRow(2))
      .toEqual(currentFundsA + currentFundsB);
    await expect(page).toMatchThemeScreenshots();
  });

  test('budget table is rendered', async () => {
    await expect(budgetPage.budgetTable).toBeVisible();
    expect(await budgetPage.getTableTotals()).toEqual({
      budgeted: expect.any(Number),
      spent: expect.any(Number),
      balance: expect.any(Number),
    });
  });

  test('enter skips hidden categories when moving to the next budget cell', async () => {
    await page.evaluate(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const $send = (window as any).$send as (
        type: string,
        args?: unknown,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ) => Promise<any>;
      const { grouped } = await $send('get-categories');
      const medicalCategory = grouped
        .flatMap(
          (group: { categories?: Array<{ name: string }> }) =>
            group.categories || [],
        )
        .find((category: { name: string }) => category.name === 'Medical');

      if (!medicalCategory) {
        throw new Error('Medical category not found');
      }

      await $send('category-update', {
        ...medicalCategory,
        hidden: true,
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (window as any).__TANSTACK_QUERY_CLIENT__.invalidateQueries({
        queryKey: ['categories', 'lists'],
      });
    });

    await expect(page.getByText('Medical', { exact: true })).toBeHidden();

    const giftBudget = budgetPage.budgetTable
      .getByTestId('row')
      .filter({ hasText: 'Gift' })
      .first()
      .getByTestId('budget')
      .first();
    await giftBudget.click();
    const giftInput = giftBudget.locator('input');
    await giftInput.fill('10');
    await giftInput.press('Enter');

    const savingsInput = budgetPage.budgetTable
      .getByTestId('row')
      .filter({ hasText: 'Savings' })
      .first()
      .getByTestId('budget')
      .first()
      .locator('input');
    await expect(savingsInput).toBeVisible();
    await expect(savingsInput).toBeFocused();
  });

  test('tab from a category group name moves to its first visible category', async () => {
    const rows = budgetPage.budgetTable.getByTestId('row');
    const groupRowIndex = await rows.evaluateAll(allRows =>
      allRows.findIndex(row => row.textContent?.includes('Usual Expenses')),
    );
    expect(groupRowIndex).toBeGreaterThanOrEqual(0);
    const firstCategoryRow = rows.nth(groupRowIndex + 1);

    await budgetPage.rightClickCategoryGroup('Usual Expenses');
    await page.getByRole('button', { name: 'Rename' }).click();

    const groupNameInput = page.locator('input').filter({
      hasValue: 'Usual Expenses',
    });
    await groupNameInput.press('Tab');

    await expect(firstCategoryRow.locator('input')).toBeFocused();
  });

  test('clicking on spent amounts opens a transaction page', async () => {
    const accountPage = await budgetPage.clickOnSpentAmountForRow(1);
    expect(page.url()).toContain('/accounts');
    expect(await accountPage.accountName.textContent()).toMatch('All Accounts');
    await page.getByRole('button', { name: 'Back' }).click();
  });

  test('right clicking a category opens context menu', async () => {
    await budgetPage.rightClickCategory(1);
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Rename' })).toBeVisible();
  });

  test('right clicking a category group opens context menu', async () => {
    await budgetPage.rightClickCategoryGroup('Usual Expenses');
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Rename' })).toBeVisible();
  });

  for (const budgetType of ['Tracking', 'Envelope'] as const) {
    test(`group budget menu supports keyboard focus and stays in place on right-click (${budgetType})`, async () => {
      const navigation = new Navigation(page);
      const settings = await navigation.goToSettingsPage();
      await settings.useBudgetType(budgetType);
      await navigation.goToBudgetPage();

      const groupRow = budgetPage.budgetTable
        .getByTestId('row')
        .filter({ hasText: 'Usual Expenses' });
      const trigger = groupRow
        .getByRole('button', {
          name: 'Open budget menu for Usual Expenses group',
        })
        .first();
      await page.mouse.move(0, 0);
      await trigger.focus();
      await expect(trigger.locator('svg')).toHaveCSS('opacity', '1');
      await expect(trigger.locator('..')).toHaveCSS('overflow', 'visible');
      await groupRow.getByTestId('budgeted').first().click({ button: 'right' });

      const menu = page.getByRole('menu');
      await expect(menu).toBeVisible();
      const initialBox = await menu.boundingBox();
      await menu.getByText('Set to 3 month average').click({ button: 'right' });
      expect(await menu.boundingBox()).toEqual(initialBox);
    });
  }

  test('right clicking budget name opens context menu', async () => {
    await page.getByTestId('budget-name').click({ button: 'right' });
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole('button', { name: 'Switch file' }),
    ).toBeVisible();
  });
});

test.describe('Budget scroll position', () => {
  let page: Page;
  let configurationPage: ConfigurationPage;
  let budgetPage: BudgetPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    budgetPage = await configurationPage.createTestFile();

    // Add enough categories to make the budget table scrollable.
    const categoryCount = 20;
    await page.evaluate(async count => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const $send = (window as any).$send as (
        type: string,
        args?: unknown,
      ) => Promise<string>;
      const groupId = await $send('category-group-create', {
        name: 'Extra Categories',
      });
      for (let i = 1; i <= count; i++) {
        await $send('category-create', { name: `Category ${i}`, groupId });
      }
      // Invalidate the category query so React re-renders with the new categories.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (window as any).__TANSTACK_QUERY_CLIENT__.invalidateQueries({
        queryKey: ['categories', 'lists'],
      });
    }, categoryCount);
    await page
      .getByText(`Category ${categoryCount}`, { exact: true })
      .waitFor({ state: 'visible' });

    await page.mouse.move(0, 0);
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('scroll position is restored when navigating back from spent transactions page', async () => {
    await budgetPage.scrollToBottom();
    const scrollTopBeforeViewingSpent = await budgetPage.getScrollTop();
    expect(scrollTopBeforeViewingSpent).toBeGreaterThan(0);

    // Click a spent-amount cell that is already visible at the current scroll position so the scroll does not change
    // before the handler captures it.
    await budgetPage.clickOnSpentAmountForLastVisibleRow();
    expect(page.url()).toContain('/accounts');

    await page.getByRole('button', { name: 'Back' }).click();
    await budgetPage.waitFor();

    const scrollTopAfterReturningFromSpent = await budgetPage.getScrollTop();
    expect(scrollTopAfterReturningFromSpent).toBe(scrollTopBeforeViewingSpent);
  });
});
