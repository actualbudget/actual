import * as monthUtils from '@actual-app/core/shared/months';
import {
  amountToCurrency,
  currencyToAmount,
} from '@actual-app/core/shared/util';
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import type { MobileBudgetPage } from './page-models/mobile-budget-page';
import { MobileNavigation } from './page-models/mobile-navigation';
import {
  addReorderFixture,
  dragToEdge,
  getReorderFixture,
} from './reorder-fixture';

const copyLastMonthBudget = async (
  budgetPage: MobileBudgetPage,
  categoryName: string,
) => {
  const budgetMenuModal = await budgetPage.openBudgetMenu(categoryName);
  await budgetMenuModal.copyLastMonthBudget();
};

const setTo3MonthAverage = async (
  budgetPage: MobileBudgetPage,
  categoryName: string,
) => {
  const budgetMenuModal = await budgetPage.openBudgetMenu(categoryName);
  await budgetMenuModal.setTo3MonthAverage();
};

const setTo6MonthAverage = async (
  budgetPage: MobileBudgetPage,
  categoryName: string,
) => {
  const budgetMenuModal = await budgetPage.openBudgetMenu(categoryName);
  await budgetMenuModal.setTo6MonthAverage();
};

const setToYearlyAverage = async (
  budgetPage: MobileBudgetPage,
  categoryName: string,
) => {
  const budgetMenuModal = await budgetPage.openBudgetMenu(categoryName);
  await budgetMenuModal.setToYearlyAverage();
};

function getAverageStartMonth(month: string) {
  const previousMonth = monthUtils.prevMonth(month);

  if (previousMonth >= monthUtils.currentMonth()) {
    return monthUtils.prevMonth(monthUtils.currentMonth());
  }

  return previousMonth;
}

async function getAverageMonthAmounts(
  budgetPage: MobileBudgetPage,
  categoryName: string,
  numberOfMonths: number,
) {
  const averageStartMonth = getAverageStartMonth(
    await budgetPage.getSelectedMonth(),
  );
  const amounts: number[] = [];
  let selectedMonth = await budgetPage.getSelectedMonth();
  let navigatedMonths = 0;

  while (selectedMonth > averageStartMonth) {
    selectedMonth = await budgetPage.goToPreviousMonth();
    navigatedMonths++;
  }

  for (let i = 0; i < numberOfMonths; i++) {
    const spentButton = await budgetPage.getButtonForSpent(categoryName);
    const spent = await spentButton.textContent();

    if (!spent) {
      throw new Error('Failed to get average month amounts');
    }

    amounts.push(currencyToAmount(spent) ?? 0);

    if (i < numberOfMonths - 1) {
      selectedMonth = await budgetPage.goToPreviousMonth();
      navigatedMonths++;
    }
  }

  for (let i = 0; i < navigatedMonths; i++) {
    await budgetPage.goToNextMonth();
  }

  return amounts;
}

function getAverageSpent(amounts: number[]) {
  let oldestActivityIndex = -1;

  for (let i = 0; i < amounts.length; i++) {
    if (amounts[i] !== 0) {
      oldestActivityIndex = i;
    }
  }

  const averageMonths =
    oldestActivityIndex === -1
      ? amounts
      : amounts.slice(0, oldestActivityIndex + 1);
  const totalSpent = averageMonths.reduce((sum, spentAmount) => {
    return sum + spentAmount;
  }, 0);

  return Math.round((totalSpent / averageMonths.length) * 100) / 100;
}

async function setBudgetAverage(
  budgetPage: MobileBudgetPage,
  categoryName: string,
  numberOfMonths: number,
  setBudgetAverageFn: (
    budgetPage: MobileBudgetPage,
    categoryName: string,
    numberOfMonths: number,
  ) => Promise<void>,
) {
  const averageSpent = getAverageSpent(
    await getAverageMonthAmounts(budgetPage, categoryName, numberOfMonths),
  );

  await setBudgetAverageFn(budgetPage, categoryName, numberOfMonths);

  return averageSpent;
}

test('keeps both month arrows in view on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 712 });
  await page.goto('/');
  await new ConfigurationPage(page).createTestFile();
  const budget = await new MobileNavigation(page).goToBudgetPage();
  const month = await budget.getSelectedMonth();

  await expect(budget.previousMonthButton).toBeInViewport({ ratio: 1 });
  await expect(budget.nextMonthButton).toBeInViewport({ ratio: 1 });
  await expect(budget.goToNextMonth()).resolves.toBe(
    monthUtils.nextMonth(month),
  );
  await expect(budget.goToPreviousMonth()).resolves.toBe(month);
});

const budgetTypes = ['Envelope', 'Tracking'] as const;

budgetTypes.forEach(budgetType => {
  test.describe(`Mobile Budget [${budgetType}]`, () => {
    let page: Page;
    let navigation: MobileNavigation;
    let configurationPage: ConfigurationPage;
    let previousGlobalIsTesting: boolean;

    test.beforeAll(() => {
      // TODO: Hack, properly mock the currentMonth function
      previousGlobalIsTesting = global.IS_TESTING;
      global.IS_TESTING = true;
    });

    test.afterAll(() => {
      // TODO: Hack, properly mock the currentMonth function
      global.IS_TESTING = previousGlobalIsTesting;
    });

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

      const settingsPage = await navigation.goToSettingsPage();
      await settingsPage.useBudgetType(budgetType);
    });

    test.afterEach(async () => {
      await page.close();
    });

    test('loads the budget page with budgeted amounts', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      await expect(budgetPage.categoryNames).toHaveText([
        'Food',
        'Restaurants',
        'Entertainment',
        'Clothing',
        'General',
        'Gift',
        'Medical',
        'Savings',
        'Cell',
        'Internet',
        'Mortgage',
        'Water',
        'Power',
        'Starting Balances',
        'Misc',
        'Income',
      ]);
      await expect(page).toMatchThemeScreenshots();
    });

    test('announces the budgeted group amount and confirms copying the group budget', async () => {
      await navigation.goToBudgetPage();
      const trigger = page.getByRole('button', {
        name: 'open budget menu for Usual Expenses group',
      });
      const amount = (await trigger.innerText()).trim();
      expect(amount).toMatch(/\d/);
      await expect(trigger).toHaveAccessibleName(
        `Budgeted ${amount}, open budget menu for Usual Expenses group`,
      );
      await trigger.click();
      await page
        .getByRole('dialog')
        .getByText("Copy last month's budget")
        .click();
      await expect(
        page.getByText(
          "Usual Expenses budgets have been set to last month's budgeted amounts.",
        ),
      ).toBeVisible();
    });

    test('announces the amounts of a category before what its buttons do', async () => {
      const budgetPage = await navigation.goToBudgetPage();
      const categoryName = await budgetPage.getCategoryNameForRow(0);

      const budgeted = await budgetPage.getButtonForBudgeted(categoryName);
      await expect(budgeted).toHaveAccessibleName(
        `Budgeted ${await budgeted.innerText()}, open budget menu for ${categoryName} category`,
      );

      const spent = await budgetPage.getButtonForSpent(categoryName);
      await expect(spent).toHaveAccessibleName(
        `Spent ${await spent.innerText()}, show transactions for ${categoryName} category`,
      );
    });

    // Page Header Tests

    test('checks that clicking the Actual logo in the page header opens the budget page menu', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      await budgetPage.openBudgetPageMenu();

      const budgetPageMenuModal = page.getByRole('dialog');

      await expect(budgetPageMenuModal).toBeVisible();
      await expect(page).toMatchThemeScreenshots();
    });

    test("checks that clicking the left arrow in the page header shows the previous month's budget", async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const selectedMonth = await budgetPage.getSelectedMonth();
      const displayMonth = monthUtils.format(
        selectedMonth,
        budgetPage.MONTH_HEADER_DATE_FORMAT,
      );

      await expect(budgetPage.heading).toHaveText(displayMonth, {
        useInnerText: true,
      });

      const previousMonth = await budgetPage.goToPreviousMonth();
      const previousDisplayMonth = monthUtils.format(
        previousMonth,
        budgetPage.MONTH_HEADER_DATE_FORMAT,
      );

      await expect(budgetPage.heading).toHaveText(previousDisplayMonth, {
        useInnerText: true,
      });
      await expect(page).toMatchThemeScreenshots();
    });

    test('checks that clicking the month in the page header opens the month menu modal', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const selectedMonth = await budgetPage.getSelectedMonth();

      await budgetPage.openMonthMenu();

      const monthMenuModal = page.getByRole('dialog');
      const monthMenuModalHeading = monthMenuModal.getByRole('heading');

      const displayMonth = monthUtils.format(
        selectedMonth,
        budgetPage.MONTH_HEADER_DATE_FORMAT,
      );
      await expect(monthMenuModalHeading).toHaveText(displayMonth);
      await expect(page).toMatchThemeScreenshots();
    });

    test("checks that clicking the right arrow in the page header shows the next month's budget", async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const selectedMonth = await budgetPage.getSelectedMonth();
      const displayMonth = monthUtils.format(
        selectedMonth,
        budgetPage.MONTH_HEADER_DATE_FORMAT,
      );

      await expect(budgetPage.heading).toHaveText(displayMonth, {
        useInnerText: true,
      });

      const nextMonth = await budgetPage.goToNextMonth();
      const nextDisplayMonth = monthUtils.format(
        nextMonth,
        budgetPage.MONTH_HEADER_DATE_FORMAT,
      );

      await expect(budgetPage.heading).toHaveText(nextDisplayMonth, {
        useInnerText: true,
      });
      await expect(page).toMatchThemeScreenshots();
    });

    // Category / Category Group Menu Tests

    test('checks that clicking the category group name opens the category group menu modal', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryGroupName = await budgetPage.getCategoryGroupNameForRow(0);
      const categoryGroupMenuModal =
        await budgetPage.openCategoryGroupMenu(categoryGroupName);

      await expect(categoryGroupMenuModal.heading).toHaveText(
        categoryGroupName,
      );
      await expect(page).toMatchThemeScreenshots();
    });

    test('checks that clicking the category name opens the category menu modal', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryName = await budgetPage.getCategoryNameForRow(0);
      const categoryMenuModal = await budgetPage.openCategoryMenu(categoryName);

      await expect(categoryMenuModal.heading).toHaveText(categoryName);
      await expect(page).toMatchThemeScreenshots();
    });

    test('moves a category to another group with drag and drop', async () => {
      // Keep both rows on screen so the drag doesn't scroll the page midway.
      await page.setViewportSize({ width: 350, height: 1000 });
      const budgetPage = await navigation.goToBudgetPage();

      const giftRow = budgetPage.categoryRows.filter({ hasText: 'Gift' });
      const internetRow = budgetPage.categoryRows.filter({
        hasText: 'Internet',
      });

      // Drop on the top edge of "Internet" to place "Gift" before it.
      await giftRow.dragTo(internetRow, { targetPosition: { x: 20, y: 5 } });

      await expect(
        page
          .getByRole('grid', { name: 'Bills expense group categories' })
          .getByTestId('category-name'),
      ).toHaveText(['Cell', 'Gift', 'Internet', 'Mortgage', 'Water', 'Power']);
    });

    test('opens the transfer confirmation when deleting a category group with transactions', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryGroupName = await budgetPage.getCategoryGroupNameForRow(0);
      const categoryGroupMenuModal =
        await budgetPage.openCategoryGroupMenu(categoryGroupName);

      await categoryGroupMenuModal.delete();

      await expect(categoryGroupMenuModal.locator).toContainText(
        'Are you sure you want to delete it?',
      );
      await expect(
        categoryGroupMenuModal.locator.getByRole('button', {
          name: 'Category',
        }),
      ).toBeVisible();
    });

    test('opens the transfer confirmation when deleting a category with transactions', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryName = await budgetPage.getCategoryNameForRow(0);
      const categoryMenuModal = await budgetPage.openCategoryMenu(categoryName);

      await categoryMenuModal.delete();

      await expect(categoryMenuModal.locator).toContainText(
        'Are you sure you want to delete it?',
      );
      await expect(
        categoryMenuModal.locator.getByRole('button', { name: 'Category' }),
      ).toBeVisible();
    });

    // Budgeted Cell Tests

    test('checks that clicking the budgeted cell opens the budget menu modal', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryName = await budgetPage.getCategoryNameForRow(0);
      const budgetMenuModal = await budgetPage.openBudgetMenu(categoryName);

      await expect(budgetMenuModal.heading).toHaveText(categoryName);
      await expect(page).toMatchThemeScreenshots();
    });

    test('filters categories to those with money available, and remembers it', async () => {
      const budgetPage = await navigation.goToBudgetPage();
      const allCategories = await budgetPage.getLoadedCategoryBalances();
      // Worked out from the data, which differs between budget types
      const withMoney = allCategories.filter(({ balance }) => balance > 0);

      await budgetPage.setCategoryFilter('Available');

      await expect
        .poll(() => budgetPage.getVisibleCategoryBalances())
        .toEqual(withMoney);
      await expect(budgetPage.categoryFilterButton).toHaveAccessibleName(
        `Filter categories: Available, ${withMoney.length} shown`,
      );
      const shown = await budgetPage.getVisibleCategoryBalances();
      await expect(
        page.getByText('No categories match this filter.'),
      ).toBeVisible({ visible: withMoney.length === 0 });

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
        .poll(() => budgetPage.getVisibleCategoryBalances())
        .toEqual(allCategories);
    });

    test('reorders around the rows a filter leaves out', async () => {
      await page.setViewportSize({ width: 400, height: 1600 });
      const budgetPage = await navigation.goToBudgetPage();
      const before = await addReorderFixture(page);
      expect(before).toEqual(['One: a, b, c', 'Two: d', 'Three: e, f']);
      await budgetPage.setCategoryFilter('Available');
      const row = (name: string) =>
        budgetPage.categoryRows.filter({
          has: page.getByText(name, { exact: true }),
        });
      await expect(row('b')).toBeVisible();
      await expect(row('c')).toBeHidden();

      // Below b, the last one listed, but ahead of the unlisted c
      await dragToEdge(row('a'), row('b'), 'bottom');
      await expect
        .poll(() => getReorderFixture(page))
        .toEqual(['One: b, a, c', 'Two: d', 'Three: e, f']);

      const group = (name: string) =>
        page.getByRole('row', { name, exact: true });
      const groupName = (name: string) =>
        group(name).getByText(name, { exact: true });
      await dragToEdge(groupName('Three'), group('One'), 'top');
      await expect
        .poll(() => getReorderFixture(page))
        .toEqual(['Three: e, f', 'One: b, a, c', 'Two: d']);
      // The order is saved before the screen shows it
      await expect
        .poll(async () => {
          const three = await group('Three').boundingBox();
          const one = await group('One').boundingBox();
          return three && one && three.y < one.y;
        })
        .toBe(true);

      // Below One, now the last one listed, but ahead of the unlisted Two.
      // Collapsed, as an expanded group's categories take the drop instead
      // Its name opens a menu, so press elsewhere on the header
      await group('One')
        .getByTestId('category-group-row')
        .click({ position: { x: 150, y: 10 } });
      await expect(row('b')).toBeHidden();
      await dragToEdge(groupName('Three'), group('One'), 'bottom');
      await expect
        .poll(() => getReorderFixture(page))
        .toEqual(['One: b, a, c', 'Three: e, f', 'Two: d']);
    });

    test('updates the budgeted amount', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryName = await budgetPage.getCategoryNameForRow(0);
      const budgetMenuModal = await budgetPage.openBudgetMenu(categoryName);

      const budgetAmount = 123;

      // Set to 123.00
      await budgetMenuModal.setBudgetAmount(`${budgetAmount}00`);

      const budgetedButton =
        await budgetPage.getButtonForBudgeted(categoryName);

      await expect(budgetedButton).toHaveText(amountToCurrency(budgetAmount));
      // Closing the menu scrolls to the refocused row, which only sometimes
      // hides the navbar; scrolling back up always shows it.
      await budgetPage.scrollToTop();
      await expect(page).toMatchThemeScreenshots();
    });

    test(`copies last month's budget`, async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryName = await budgetPage.getCategoryNameForRow(3);
      const budgetedButton =
        await budgetPage.getButtonForBudgeted(categoryName);

      await budgetPage.goToPreviousMonth();

      const lastMonthBudget = await budgetedButton.textContent();

      if (!lastMonthBudget) {
        throw new Error('Failed to get last month budget');
      }

      await budgetPage.goToNextMonth();

      await copyLastMonthBudget(budgetPage, categoryName);

      await expect(budgetedButton).toHaveText(lastMonthBudget);
      await expect(page).toMatchThemeScreenshots();
    });

    (
      [
        [3, setTo3MonthAverage],
        [6, setTo6MonthAverage],
        [12, setToYearlyAverage],
      ] as const
    ).forEach(([numberOfMonths, setBudgetAverageFn]) => {
      test(`set budget to ${numberOfMonths} month average`, async () => {
        const budgetPage = await navigation.goToBudgetPage();

        const categoryName = await budgetPage.getCategoryNameForRow(3);

        const averageSpent = await setBudgetAverage(
          budgetPage,
          categoryName,
          numberOfMonths,
          setBudgetAverageFn,
        );

        const budgetedButton =
          await budgetPage.getButtonForBudgeted(categoryName);

        await expect(budgetedButton).toHaveText(
          amountToCurrency(Math.abs(averageSpent)),
        );
        await expect(page).toMatchThemeScreenshots();
      });
    });

    test(`applies budget template`, async () => {
      const settingsPage = await navigation.goToSettingsPage();
      await settingsPage.enableExperimentalFeature('Goal templates');

      const budgetPage = await navigation.goToBudgetPage();

      const categoryName = await budgetPage.getCategoryNameForRow(1);

      const amountToTemplate = 123;

      const categoryMenuModal = await budgetPage.openCategoryMenu(categoryName);
      const automationsModal = await categoryMenuModal.editAutomations();
      await automationsModal
        .getByRole('button', { name: 'Add an automation' })
        .click();
      const amountField = automationsModal.locator('#amount-field');
      // Tapping first keeps the caret move on focus from undoing fill's selection
      await amountField.click();
      await amountField.fill(`${amountToTemplate}00`);
      await amountField.press('Enter');
      await automationsModal
        .getByRole('spinbutton', { name: 'Priority' })
        .fill('0');
      await automationsModal
        .getByRole('button', { name: 'Back', exact: true })
        .click();
      await automationsModal
        .getByRole('button', { name: 'Save', exact: true })
        .click();
      await expect(automationsModal).toBeHidden();

      const budgetedButton =
        await budgetPage.getButtonForBudgeted(categoryName);

      const budgetMenuModal = await budgetPage.openBudgetMenu(categoryName);
      await budgetMenuModal.applyBudgetTemplate();

      await expect(budgetedButton).toHaveText(
        amountToCurrency(amountToTemplate),
      );
      await expect(page).toMatchThemeScreenshots();
    });

    // Spent Cell Tests

    test('checks that clicking spent cell redirects to the category transactions page', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryName = await budgetPage.getCategoryNameForRow(0);
      const accountPage = await budgetPage.openSpentPage(categoryName);

      await expect(accountPage.heading).toContainText(categoryName);
      await expect(accountPage.transactionList).toBeVisible();
      await expect(page).toMatchThemeScreenshots();
    });

    // Balance Cell Tests

    test('checks that clicking the balance cell opens the balance menu modal', async () => {
      const budgetPage = await navigation.goToBudgetPage();

      const categoryName = await budgetPage.getCategoryNameForRow(0);
      const balanceMenuModal = await budgetPage.openBalanceMenu(categoryName);

      await expect(balanceMenuModal.heading).toHaveText(categoryName);
      await expect(page).toMatchThemeScreenshots();
    });

    if (budgetType === 'Envelope') {
      test('checks that clicking the To Budget/Overbudgeted amount opens the budget summary menu modal', async () => {
        const budgetPage = await navigation.goToBudgetPage();

        const envelopeBudgetSummaryModal =
          await budgetPage.openEnvelopeBudgetSummary();

        await expect(envelopeBudgetSummaryModal.heading).toHaveText(
          'Budget Summary',
        );
        await expect(page).toMatchThemeScreenshots();
      });
    }

    if (budgetType === 'Tracking') {
      test('checks that clicking the Saved/Projected Savings/Overspent amount opens the budget summary menu modal', async () => {
        const budgetPage = await navigation.goToBudgetPage();

        const trackingBudgetSummaryModal =
          await budgetPage.openTrackingBudgetSummary();

        await expect(trackingBudgetSummaryModal.heading).toHaveText(
          'Budget Summary',
        );
        await expect(page).toMatchThemeScreenshots();
      });
    }
  });
});
