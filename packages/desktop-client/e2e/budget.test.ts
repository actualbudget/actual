import { nextMonth } from '@actual-app/core/shared/months';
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

  test('budget shortcuts use the original bindings until customized and can be reset', async () => {
    const navigation = new Navigation(page);
    const settings = await navigation.goToSettingsPage();
    await settings.enableExperimentalFeature('Customize keyboard shortcuts');
    const arrows = page.getByRole('checkbox', {
      name: 'Navigate with arrow keys',
    });
    await expect(arrows).not.toBeChecked();
    await navigation.goToBudgetPage();
    const cell = budgetPage.budgetTable
      .getByTestId('row')
      .filter({ hasText: 'Entertainment' })
      .getByTestId('budget')
      .first();
    const next = budgetPage.budgetTable
      .getByTestId('row')
      .filter({ hasText: 'Clothing' })
      .getByTestId('budget')
      .first();
    await cell.click();
    await page.keyboard.press('Tab');
    await expect(next.locator('input')).toBeFocused();
    await navigation.goToSettingsPage();
    await settings.goToSection('Experimental');
    await page
      .getByRole('button', { name: 'Use spreadsheet shortcuts' })
      .click();
    await expect(arrows).toBeChecked();
    await page
      .getByRole('button', { name: /Enter Move to next category/ })
      .click();
    await page.getByText('Save and stop editing', { exact: true }).click();
    await navigation.goToBudgetPage();
    await cell.click();
    await page.keyboard.type('275');
    await page.keyboard.press('Enter');
    await expect(cell).toHaveText('275.00');
    await expect(
      budgetPage.budgetTable.getByTestId('budget').locator('input'),
    ).toHaveCount(0);
    await navigation.goToSettingsPage();
    await settings.goToSection('Experimental');
    await page.getByRole('button', { name: 'Restore defaults' }).click();
    await expect(arrows).not.toBeChecked();
    await expect(
      page.getByRole('button', { name: /Move to next category/ }),
    ).toHaveCount(2);
  });

  test('spreadsheet shortcuts keep the category selected across month changes', async () => {
    const navigation = new Navigation(page);
    const settings = await navigation.goToSettingsPage();
    await settings.enableExperimentalFeature('Customize keyboard shortcuts');
    await page
      .getByRole('button', { name: 'Use spreadsheet shortcuts' })
      .click();
    await navigation.goToBudgetPage();
    const originalMonth = await budgetPage.getSelectedMonth();
    const cell = budgetPage.budgetTable
      .getByTestId('row')
      .filter({ hasText: 'Entertainment' })
      .getByTestId('budget')
      .first();
    const input = cell.locator('input');
    await cell.click();
    await page.keyboard.type('2*350+100');
    await page.keyboard.press('Tab');
    await expect
      .poll(() => budgetPage.getSelectedMonth())
      .toBe(nextMonth(originalMonth));
    await expect(input).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect.poll(() => budgetPage.getSelectedMonth()).toBe(originalMonth);
    await expect(input).toHaveValue('800.00');
    await page.keyboard.type('999');
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('800.00');
    await expect
      .poll(() =>
        input.evaluate(
          el =>
            el instanceof HTMLInputElement &&
            el.selectionStart === 0 &&
            el.selectionEnd === el.value.length,
        ),
      )
      .toBe(true);
    await page.keyboard.press('ArrowDown');
    await expect(
      budgetPage.budgetTable
        .getByTestId('row')
        .filter({ hasText: 'Clothing' })
        .locator('input'),
    ).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(input).toBeFocused();
    await page.keyboard.press('F2');
    await page.keyboard.press('ArrowLeft');
    await expect(input).toBeFocused();
    await expect(budgetPage.selectedMonthButton).toHaveAttribute(
      'data-month',
      originalMonth,
    );
    await page.keyboard.press('Escape');
    await expect
      .poll(() =>
        input.evaluate(
          el => el instanceof HTMLInputElement && el.selectionStart === 0,
        ),
      )
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(budgetPage.budgetTableScrollContainer).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
      budgetPage.budgetTable.getByTestId('budget').first().locator('input'),
    ).toBeFocused();
  });

  test('month navigation keeps a rejected draft and waits for the next cell', async () => {
    const navigation = new Navigation(page);
    const settings = await navigation.goToSettingsPage();
    await settings.enableExperimentalFeature('Customize keyboard shortcuts');
    await page
      .getByRole('button', { name: 'Use spreadsheet shortcuts' })
      .click();
    await navigation.goToBudgetPage();
    const originalMonth = await budgetPage.getSelectedMonth();
    const cell = budgetPage.budgetTable
      .getByTestId('row')
      .filter({ hasText: 'Entertainment' })
      .getByTestId('budget')
      .first();
    const input = cell.locator('input');
    await cell.click();
    await page.keyboard.type('2*350+100');

    // Reject the first save, then hold the destination's cell reads until released.
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage;
      let rejectSave = true;
      const held: Array<() => void> = [];
      Worker.prototype.postMessage = function (
        this: Worker,
        ...args: Parameters<Worker['postMessage']>
      ) {
        const [message] = args;
        if (rejectSave && message?.name === 'budget/budget-amount') {
          rejectSave = false;
          this.dispatchEvent(
            new MessageEvent('message', {
              data: {
                type: 'error',
                id: message.id,
                error: 'Test save failure',
              },
            }),
          );
        } else if (message?.name === 'get-cell') {
          held.push(() => post.apply(this, args));
        } else {
          post.apply(this, args);
        }
      };
      window.addEventListener(
        'release-cells',
        () => {
          Worker.prototype.postMessage = post;
          for (const send of held) {
            send();
          }
        },
        { once: true },
      );
    });

    await page.keyboard.press('Tab');
    await expect(
      page.getByText(/error applying the budget action/i),
    ).toBeVisible();
    await expect(input).toBeEditable();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('2*350+100');
    expect(await budgetPage.getSelectedMonth()).toBe(originalMonth);

    await page.keyboard.press('Tab');
    await expect
      .poll(() => budgetPage.getSelectedMonth())
      .toBe(nextMonth(originalMonth));
    await expect(budgetPage.budgetTableScrollContainer).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(budgetPage.budgetTableScrollContainer).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(budgetPage.budgetTableScrollContainer).toBeFocused();
    await page.evaluate(() => window.dispatchEvent(new Event('release-cells')));
    await expect(input).toBeFocused();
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
