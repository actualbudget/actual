import path from 'path';

import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

test.describe('Onboarding', () => {
  let page: Page;
  let navigation: Navigation;
  let configurationPage: ConfigurationPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    navigation = new Navigation(page);
    configurationPage = new ConfigurationPage(page);

    await page.goto('/');
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('keeps the server address and Connect button in view on narrow screens', async () => {
    await page.setViewportSize({ width: 280, height: 712 });
    await configurationPage.clickOnConnectServer();

    const address = page.getByPlaceholder('https://example.com');
    await address.fill('https://budget.example.com');
    await expect(address).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole('button', { name: 'Connect', exact: true }),
    ).toBeInViewport({ ratio: 1 });
  });

  test('checks the page visuals', { tag: '@vrt' }, async () => {
    await expect(page.getByText('Welcome to Actual')).toBeVisible();
    await expect(page).toMatchThemeScreenshots();

    await configurationPage.clickOnConnectServer();
    await expect(configurationPage.heading).toHaveText('Connect to a server');
    await expect(page).toMatchThemeScreenshots();
  });

  test('creates a new budget file by importing YNAB4 budget', async () => {
    const budgetPage = await configurationPage.importBudget(
      'YNAB4',
      path.resolve(__dirname, 'data/ynab4-demo-budget.zip'),
    );

    await expect(budgetPage.budgetTable).toBeVisible({ timeout: 30000 });

    const accountPage = await navigation.goToAccountPage(
      'Account1 with Starting Balance',
    );
    await expect(accountPage.accountBalance).toHaveText('-400.00');

    await navigation.goToAccountPage('Account2 no Starting Balance');
    await expect(accountPage.accountBalance).toHaveText('2,607.00');
  });

  test('creates a new budget file by importing nYNAB budget', async () => {
    const budgetPage = await configurationPage.importBudget(
      'nYNAB',
      path.resolve(__dirname, 'data/ynab5-demo-budget.json'),
    );

    await expect(budgetPage.budgetTable).toBeVisible({ timeout: 30000 });

    const accountPage = await navigation.goToAccountPage('Checking');
    await expect(accountPage.accountBalance).toHaveText('2,600.00');

    await navigation.goToAccountPage('Saving');
    await expect(accountPage.accountBalance).toHaveText('250.00');

    await navigation.goToSchedulesPage();
    const scheduleRows = page.getByTestId('table').getByTestId('row');
    const scheduleNames = [
      'Scheduled - repeated every four weeks',
      'Scheduled - repeated every other week',
      'Scheduled - repeated every other year',
      'Scheduled - repeated every four months',
      'Scheduled - repeated twice a month',
      'Scheduled - repeated monthly',
      'Scheduled - repeated weekly',
      'Scheduled - not repeated',
      'Scheduled - repeated twice a year',
      'Scheduled - repeated yearly',
      'Scheduled - repeated every other month',
      'Scheduled - repeated every three months',
      'Scheduled - repeated daily',
      'Scheduled - split categories monthly',
      'Scheduled - transfer to Saving',
    ];

    for (const scheduleName of scheduleNames) {
      await expect(scheduleRows.filter({ hasText: scheduleName })).toHaveCount(
        1,
      );
    }
  });

  test('creates a new budget file by importing Actual budget', async () => {
    const budgetPage = await configurationPage.importBudget(
      'Actual',
      path.resolve(__dirname, 'data/actual-demo-budget.zip'),
    );

    await expect(budgetPage.budgetTable).toBeVisible({ timeout: 20_000 });

    const accountPage = await navigation.goToAccountPage('Ally Savings');
    await expect(accountPage.accountBalance).toHaveText('1,772.80');

    await navigation.goToAccountPage('Roth IRA');
    await expect(accountPage.accountBalance).toHaveText('2,745.81');
  });

  test('creates a new empty budget file', async () => {
    const budgetPage = await configurationPage.startFresh();

    await expect(budgetPage.budgetTable).toBeVisible();

    const accountPage = await navigation.goToAccountPage('All accounts');
    await expect(accountPage.accountName).toBeVisible();
    await expect(accountPage.accountName).toHaveText('All Accounts');
    await expect(accountPage.accountBalance).toHaveText('0.00');
  });

  test(
    'creates a budget with what is set on the setup page',
    { tag: '@vrt' },
    async () => {
      await configurationPage.openNewBudgetSetup();
      await expect(page).toMatchThemeScreenshots();

      const nameInput = page.getByLabel('Name', { exact: true });
      await expect(nameInput).toHaveValue('My Finances');
      await nameInput.fill('Household');
      await page.getByText('Tracking budgeting', { exact: true }).click();
      await expect(
        page.getByRole('radio', { name: /Tracking budgeting/ }),
      ).toBeChecked();
      // Folded away under what it stands at, and opened to change it
      const formatting = page.getByRole('button', { name: /Formatting/ });
      await expect(formatting).toContainText('1,000.33 · MM/DD/YYYY · Sunday');
      await formatting.click();
      // By its whole name: the section's own button has the format in its too
      await page
        .getByRole('button', { name: 'Date format MM/DD/YYYY', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'DD.MM.YYYY', exact: true })
        .click();
      await expect(formatting).toContainText('1,000.33 · DD.MM.YYYY · Sunday');

      const budgetPage = await configurationPage.createBudget();
      await expect(budgetPage.budgetTable).toBeVisible();
      await expect(page.getByText('Household', { exact: true })).toBeVisible();

      const settingsPage = await navigation.goToSettingsPage();
      await settingsPage.goToSection('General');
      await expect(
        settingsPage.settings.getByRole('button', { name: 'DD.MM.YYYY' }),
      ).toBeVisible();
      await expect(settingsPage.switchBudgetTypeButton).toHaveText(
        'Switch to envelope budgeting',
      );
    },
  );

  test('does not create a budget with a name that is taken', async () => {
    const budgetPage = await configurationPage.startFresh();
    await expect(budgetPage.budgetTable).toBeVisible();
    await page.evaluate(() => window.$send('close-budget'));
    await page.reload();

    await page.getByRole('button', { name: 'Create new file' }).click();
    const nameInput = page.getByLabel('Name', { exact: true });
    // Suggested so as not to clash with the first budget
    await expect(nameInput).toHaveValue('My Finances 1');

    await nameInput.fill('My Finances');
    await page.getByRole('button', { name: 'Create budget' }).click();
    await expect(page.getByText('"My Finances" already exists')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'New budget' }),
    ).toBeVisible();
  });

  test('keeps what was entered on the way to the server page and back', async () => {
    await configurationPage.openNewBudgetSetup();
    const nameInput = page.getByLabel('Name', { exact: true });
    await nameInput.fill('Household');
    await page.getByText('Tracking budgeting', { exact: true }).click();

    await page.getByRole('link', { name: 'Connect to a server' }).click();
    await expect(
      page.getByRole('heading', { name: 'Connect to a server' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();

    await configurationPage.waitForNewBudgetSetup();
    await expect(nameInput).toHaveValue('Household');
    await expect(
      page.getByRole('radio', { name: /Tracking budgeting/ }),
    ).toBeChecked();
  });

  test('keeps the setup page when it is reloaded', async () => {
    await configurationPage.openNewBudgetSetup();

    // Opened by its address this time, and not from the start page
    await page.reload();

    await configurationPage.waitForNewBudgetSetup();
    await expect(page).toHaveURL(/\/new-budget$/);
  });

  test('navigates back to start page by clicking on "no server" in an empty budget file', async () => {
    const budgetPage = await configurationPage.startFresh();

    await expect(budgetPage.budgetTable).toBeVisible();

    await navigation.clickOnNoServer();
    await page.getByRole('button', { name: 'Start using a server' }).click();

    await expect(configurationPage.heading).toHaveText('Connect to a server');
  });
});
