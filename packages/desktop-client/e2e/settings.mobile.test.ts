import type { Browser, Page } from '@playwright/test';

import { addE2EInitScripts, CHROME_USER_AGENT, expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import { MobileNavigation } from './page-models/mobile-navigation';
import { MobileTransactionEntryPage } from './page-models/mobile-transaction-entry-page';

test.describe('Mobile Settings', () => {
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

  test('checks that settings page can be opened', async () => {
    const settingsPage = await navigation.goToSettingsPage();
    await expect(page).toMatchThemeScreenshots();

    const downloadPromise = page.waitForEvent('download');

    await settingsPage.exportData();

    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^\d{4}-\d{2}-\d{2}-.*.zip$/);
    await expect(page).toMatchThemeScreenshots();
  });

  test('opens the chosen start page', async () => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/budget$/);
    await page.goto('/does-not-exist');
    await expect(page).toHaveURL(/\/budget$/);

    const settingsPage = await navigation.goToSettingsPage();
    await settingsPage.setMobileStartPage('Accounts');

    await page.goto('/');
    await expect(page).toHaveURL(/\/accounts$/);
    await expect(navigation.navbar).toBeVisible();

    // The redirect replaces `/` in the history, so Back returns to Settings
    // instead of bouncing through the start page or /budget
    await page.goBack();
    await expect(page).toHaveURL(/\/settings\/general$/);

    await page.goto('/does-not-exist');
    await expect(page).toHaveURL(/\/accounts$/);

    await page.goto('/settings/general');
    await settingsPage.setMobileStartPage('Schedules');
    await page.goto('/');
    await expect(page).toHaveURL(/\/schedules$/);
    await expect(navigation.navbar).toBeVisible();
  });

  test('leaves the transaction start page for the budget', async () => {
    const settingsPage = await navigation.goToSettingsPage();
    await settingsPage.setMobileStartPage('Transaction');

    const transactionEntryPage = new MobileTransactionEntryPage(page);
    await page.goto('/');
    await expect(page).toHaveURL(/\/transactions\/new$/);
    await transactionEntryPage.waitFor();
    await expect(transactionEntryPage.header).toHaveText('New Transaction');

    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/budget$/);

    await page.goto('/');
    await expect(page).toHaveURL(/\/transactions\/new$/);
    await transactionEntryPage.waitFor();
    await transactionEntryPage.fillAmount('12.34');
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
    await transactionEntryPage.createTransaction();
    await expect(page).toHaveURL(/\/budget$/);
  });

  // The installed app's "Add transaction" shortcut and a new tab both open
  // with no earlier history. This needs a context that can hold a second tab
  // with the same budget open, as a follower of the first.
  async function openFreshTransactionStartPageTab(browser: Browser) {
    const context = await browser.newContext({
      viewport: { width: 350, height: 600 },
      userAgent: CHROME_USER_AGENT,
    });
    await addE2EInitScripts(context);
    const setupTab = await context.newPage();
    await setupTab.goto('/');
    await new ConfigurationPage(setupTab).createTestFile();
    const settingsPage = await new MobileNavigation(
      setupTab,
    ).goToSettingsPage();
    await settingsPage.setMobileStartPage('Transaction');

    // `window.open` gives a tab whose only history entry is the app, unlike
    // `context.newPage()`, which keeps an about:blank entry
    const [freshTab] = await Promise.all([
      context.waitForEvent('page'),
      setupTab.evaluate(() => {
        window.open('/', '_blank', 'noopener');
      }),
    ]);
    // A follower tab loads the budget from the leader, which can be slow
    await expect(freshTab).toHaveURL(/\/transactions\/new$/, {
      timeout: 60_000,
    });
    const transactionEntryPage = new MobileTransactionEntryPage(freshTab);
    // The heading also shows while the budget is still loading, so wait for
    // the form itself: it is what adds the budget behind it in the history
    await transactionEntryPage.waitFor();
    await expect(transactionEntryPage.header).toHaveText('New Transaction');

    return { context, freshTab, transactionEntryPage };
  }

  test('browser Back from a fresh transaction start page tab does not loop', async ({
    browser,
  }) => {
    const { context, freshTab } =
      await openFreshTransactionStartPageTab(browser);

    await freshTab.goBack();
    await expect(freshTab).toHaveURL(/\/budget$/);
    await expect(new MobileNavigation(freshTab).navbar).toBeVisible();
    await context.close();
  });

  test('saving from a fresh transaction start page tab leaves one Back to exit', async ({
    browser,
  }) => {
    const { context, freshTab, transactionEntryPage } =
      await openFreshTransactionStartPageTab(browser);

    await transactionEntryPage.fillAmount('12.34');
    await transactionEntryPage.header.click();
    await transactionEntryPage.fillField(
      freshTab.getByTestId('payee-field'),
      'Kroger',
    );
    await transactionEntryPage.fillField(
      freshTab.getByTestId('category-field'),
      'Clothing',
    );
    await transactionEntryPage.fillField(
      freshTab.getByTestId('account-field'),
      'Ally Savings',
    );
    await transactionEntryPage.createTransaction();
    await expect(freshTab).toHaveURL(/\/budget$/);
    await expect(new MobileNavigation(freshTab).navbar).toBeVisible();

    // Saving goes back to the budget entry instead of stacking a second
    // budget entry on top of it, so the next Back leaves the app right away
    // rather than doing nothing visible
    await expect
      .poll(() => freshTab.evaluate(() => window.navigation.canGoBack))
      .toBe(false);
    await context.close();
  });

  test('keeps the start page per budget', async () => {
    const settingsPage = await navigation.goToSettingsPage();
    await settingsPage.setMobileStartPage('Accounts');

    await settingsPage.backButton.click();
    await page.getByRole('button', { name: 'Switch file' }).click();
    await page.getByRole('button', { name: 'Create test file' }).click();
    await expect(page).toHaveURL(/\/budget$/);

    await page.goto('/');
    await expect(page).toHaveURL(/\/budget$/);
  });
});
