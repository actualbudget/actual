import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import type { BudgetPage } from './page-models/budget-page';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';
import {
  addReorderFixture,
  dragToEdge,
  getExpenseGroupNames,
  getReorderFixture,
} from './reorder-fixture';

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

  test.describe('category filter', () => {
    test('shows only categories with money available, and remembers it', async () => {
      await budgetPage.setCategoryFilter('Available');

      await expect(budgetPage.categoryFilterButton).toHaveAccessibleName(
        /^Filter categories: Available, \d+ shown$/,
      );
      const shown = await budgetPage.getLoadedCategoryBalances();
      await budgetPage.categoryFilterButton.click();
      await expect(
        page
          .getByRole('dialog')
          .getByRole('button', { name: `Available (${shown.length})` }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      for (const { name, balance } of shown) {
        expect(balance, `${name} should have money available`).toBeGreaterThan(
          0,
        );
      }

      await page.reload();
      await budgetPage.waitFor();
      await budgetPage.waitForCategoryFilter();
      await expect(budgetPage.categoryFilterButton).toHaveAccessibleName(
        `Filter categories: Available, ${shown.length} shown`,
      );
      await expect
        .poll(() => budgetPage.getVisibleCategoryBalances())
        .toEqual(shown);

      await budgetPage.setCategoryFilter('All');
      await expect(budgetPage.categoryFilterButton).toHaveAccessibleName(
        'Filter categories',
      );
      await expect
        .poll(
          async () => (await budgetPage.getVisibleCategoryBalances()).length,
        )
        .toBeGreaterThan(shown.length);
    });

    test('keeps an edited category on screen until the filter changes', async () => {
      await budgetPage.setCategoryFilter('Available');
      const [first, ...rest] = await budgetPage.getLoadedCategoryBalances();
      const row = budgetPage.budgetTable
        .getByTestId('row')
        .filter({ hasText: first.name })
        .first();
      const budgetedText = await row
        .getByTestId('budget')
        .first()
        .textContent();
      const budgeted = Math.round(
        parseFloat((budgetedText ?? '').replace(/,/g, '')) * 100,
      );

      // Take away the whole balance, so it no longer has money available
      await budgetPage.setBudgetedAmount(
        first.name,
        ((budgeted - first.balance) / 100).toFixed(2),
      );

      await expect(row.getByTestId('balance').first()).toHaveText('0.00');
      // Still shown, but no longer counted
      await expect(budgetPage.categoryFilterButton).toHaveAccessibleName(
        `Filter categories: Available, ${rest.length} shown`,
      );
      expect((await budgetPage.getLoadedCategoryBalances())[0].name).toBe(
        first.name,
      );

      await budgetPage.setCategoryFilter('All');
      await budgetPage.setCategoryFilter('Available');
      await expect
        .poll(async () =>
          (await budgetPage.getVisibleCategoryBalances()).map(
            ({ name }) => name,
          ),
        )
        .not.toContain(first.name);
    });

    test('shows only overspent categories', async () => {
      const [first] = await budgetPage.getLoadedCategoryBalances();
      const row = budgetPage.budgetTable
        .getByTestId('row')
        .filter({ hasText: first.name })
        .first();
      const budgetedText = await row
        .getByTestId('budget')
        .first()
        .textContent();
      const budgeted = Math.round(
        parseFloat((budgetedText ?? '').replace(/,/g, '')) * 100,
      );

      // Budget 10.00 less than the category has left, so it is overspent
      await budgetPage.setBudgetedAmount(
        first.name,
        ((budgeted - first.balance - 1000) / 100).toFixed(2),
      );
      await expect(row.getByTestId('balance').first()).toHaveText('-10.00');

      await budgetPage.setCategoryFilter('Overspent');
      await expect(budgetPage.categoryFilterButton).toHaveAccessibleName(
        /^Filter categories: Overspent, \d+ shown$/,
      );
      const shown = await budgetPage.getLoadedCategoryBalances();
      expect(shown.map(({ name }) => name)).toContain(first.name);
      for (const { name, balance } of shown) {
        expect(balance, `${name} should be overspent`).toBeLessThan(0);
      }
    });

    test('keeps a group and category added while filtering on screen', async () => {
      await budgetPage.setCategoryFilter('Available');

      await budgetPage.budgetTable
        .getByRole('button', { name: 'Add group' })
        .click();
      await page.keyboard.type('Added group');
      await page.keyboard.press('Enter');
      const group = budgetPage.budgetTable.getByText('Added group', {
        exact: true,
      });
      await expect(group).toBeVisible();

      await budgetPage.rightClickCategoryGroup('Added group');
      await page.getByRole('button', { name: 'Add category' }).click();
      await page.keyboard.type('Added category');
      await page.keyboard.press('Enter');
      await expect(
        budgetPage.budgetTable.getByText('Added category', { exact: true }),
      ).toBeVisible();

      await budgetPage.setCategoryFilter('Overspent');
      await expect(group).toBeHidden();
    });

    test('reorders around the rows it leaves out', async () => {
      // Keep every row on screen, so a drag does not scroll the table midway
      await page.setViewportSize({ width: 1280, height: 1400 });
      const before = await addReorderFixture(page);
      expect(before).toEqual(['One: a, b, c', 'Two: d', 'Three: e, f']);
      await budgetPage.setCategoryFilter('Available');
      const row = (name: string) =>
        budgetPage.budgetTable
          .getByTestId('row')
          .filter({ has: page.getByText(name, { exact: true }) });
      const name = (text: string) =>
        budgetPage.budgetTable.getByText(text, { exact: true });
      // Only a, b, e are listed, so group Two is not
      await expect(row('e')).toBeVisible();
      await expect(row('Two')).toBeHidden();

      // Onto the top edge of Three: the end of One, the group seen above it
      await dragToEdge(name('e'), row('Three'), 'top');
      await expect
        .poll(() => getReorderFixture(page))
        .toEqual(['One: a, b, c, e', 'Two: d', 'Three: f']);

      // Below b, ahead of the unlisted c
      await dragToEdge(name('a'), row('b'), 'bottom');
      await expect
        .poll(() => getReorderFixture(page))
        .toEqual(['One: b, a, c, e', 'Two: d', 'Three: f']);

      // Three has nothing left to list; Bills goes below One, ahead of Two
      await expect(row('Three')).toBeHidden();
      await dragToEdge(name('Bills'), row('e'), 'bottom');
      await expect
        .poll(() => getExpenseGroupNames(page))
        .toEqual(['Usual Expenses', 'One', 'Bills', 'Two', 'Three']);
    });

    test('offers goal-based filters only while goal templates are on', async () => {
      expect(await budgetPage.getCategoryFilterOptions()).toEqual([
        'All',
        'Available',
        'Overspent',
      ]);

      const settingsPage = await new Navigation(page).goToSettingsPage();
      await settingsPage.enableExperimentalFeature('Goal templates');
      await new Navigation(page).goToBudgetPage();

      expect(await budgetPage.getCategoryFilterOptions()).toEqual([
        'All',
        'Underbudgeted',
        'Overbudgeted',
        'Available',
        'Overspent',
      ]);

      // The demo budget has no goals, so nothing is underbudgeted
      await budgetPage.setCategoryFilter('Underbudgeted');
      await expect(budgetPage.categoryFilterButton).toHaveAccessibleName(
        'Filter categories: Underbudgeted, 0 shown',
      );
      await expect(
        page.getByText('No categories match this filter.'),
      ).toBeVisible();
      await expect(
        budgetPage.budgetTable.getByRole('button', { name: 'Add group' }),
      ).toBeVisible();
    });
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

  test('scroll position is restored when a category filter is on', async () => {
    // Give the added categories money, so enough of them match to scroll
    await page.evaluate(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const $send = (window as any).$send;
      const { list } = await $send('get-categories');
      // The month the app takes for the current one under Playwright
      const month = '2017-01';
      for (const { id, name } of list) {
        if (/^Category \d+$/.test(name)) {
          await $send('budget/budget-amount', {
            category: id,
            month,
            amount: 1000,
          });
        }
      }
    });
    await budgetPage.setCategoryFilter('Available');
    await budgetPage.scrollToBottom();
    const scrollTop = await budgetPage.getScrollTop();
    expect(scrollTop).toBeGreaterThan(0);

    await budgetPage.clickOnSpentAmountForLastVisibleRow();
    await page.getByRole('button', { name: 'Back' }).click();
    await budgetPage.waitFor();

    await expect.poll(() => budgetPage.getScrollTop()).toBe(scrollTop);
  });
});
