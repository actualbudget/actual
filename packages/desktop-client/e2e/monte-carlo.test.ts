import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import type { MonteCarloReportPage } from './page-models/monte-carlo-report-page';
import { Navigation } from './page-models/navigation';
import type { ReportsPage } from './page-models/reports-page';

// The simulation is seeded and the demo budget is generated from a fixed
// sequence under Playwright, so every number on these screens is stable:
// the screenshots pin the results, not just the layout
test.describe('Monte Carlo analysis', () => {
  let page: Page;
  let navigation: Navigation;
  let reportsPage: ReportsPage;
  let reportPage: MonteCarloReportPage;

  test.beforeEach(async ({ browser }) => {
    // browser.newPage does not inherit the configured context's user agent;
    // the demo budget is only reproducible under Actual's test user agent
    page = await browser.newPage({ userAgent: 'playwright' });
    navigation = new Navigation(page);
    const configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    await configurationPage.createTestFile();

    reportsPage = await navigation.goToReportsPage();
    await reportsPage.waitToLoad();
    await reportsPage.addWidget('Monte Carlo analysis');
    reportPage = await reportsPage.goToMonteCarloPage();
    await reportPage.waitToLoad();
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('simulates the default plan', { tag: '@vrt' }, async () => {
    await reportPage.successRate.scrollIntoViewIfNeeded();
    await expect(reportPage.main).toMatchThemeScreenshots();
  });

  test(
    'configures a plan, saves it and reads it back',
    { tag: '@vrt' },
    async () => {
      test.setTimeout(120_000);

      // Saving 10,000 a year into a linked pension until 66, then retiring
      // at 67 on 50,000 a year with 24,000 of it from Social Security
      await reportPage.fillField('Your current age', '40');
      await reportPage.fillField('Pot must last until age', '90');

      // A linked pot takes the account's live balance as its starting balance
      await reportPage.selectTab('Investment pots');
      await reportPage.selectOption('None', 'Vanguard 401k');

      await reportPage.selectTab('Contributions');
      await reportPage.main
        .getByRole('button', { name: 'Add contribution' })
        .click();
      await reportPage.fillField('Contribution name', 'Pension saving');
      await reportPage.fillField('To age', '66');
      await reportPage.fillField('Amount (per year)', '10000');

      await reportPage.selectTab('Income');
      await reportPage.main.getByRole('button', { name: 'Add income' }).click();
      await reportPage.fillField('Income name', 'Social Security');
      await reportPage.fillField('From age', '67');
      await reportPage.fillField('Amount (per year)', '24000');
      await reportPage.fillField('Tax (%)', '10');

      await reportPage.selectTab('Spending');
      await reportPage.fillFieldAfter('Phase 1', '0');
      await reportPage.main.getByRole('button', { name: 'Add phase' }).click();
      await reportPage.fillField('From age', '67');
      await reportPage.fillFieldAfter('Phase 2', '50000', 2);
      await expect(
        reportPage.main.getByLabel('From age', { exact: true }),
      ).toHaveValue('67');
      await expect(await reportPage.fieldAfter('Phase 2', 2)).toHaveValue(
        '50,000.00',
      );

      await reportPage.waitToLoad();
      await reportPage.scrollToResults();
      await expect(reportPage.main).toMatchThemeScreenshots();

      await reportPage.saveWidget();

      // The dashboard card runs the same plan
      reportsPage = await navigation.goToReportsPage();
      await reportsPage.waitToLoad();
      const card = await reportsPage.getDashboardCard(/^Monte Carlo Analysis/);
      await expect(card).toContainText('Success rate to age 90');
      await expect(card).toMatchThemeScreenshots();

      // The saved plan survives a reload
      await page.reload();
      await reportsPage.waitToLoad();
      reportPage = await reportsPage.goToMonteCarloPage();
      await reportPage.waitToLoad();
      await expect(
        reportPage.main.getByLabel('Your current age', { exact: true }),
      ).toHaveValue('40');
      await expect(
        reportPage.main.getByLabel('Pot must last until age', { exact: true }),
      ).toHaveValue('90');
      await reportPage.selectTab('Investment pots');
      await expect(
        reportPage.main.getByRole('button', {
          name: 'Vanguard 401k',
          exact: true,
        }),
      ).toBeVisible();
      await reportPage.selectTab('Contributions');
      await expect(
        reportPage.main.getByLabel('Amount (per year)', { exact: true }),
      ).toHaveValue('10,000.00');
      await reportPage.selectTab('Spending');
      await expect(await reportPage.fieldAfter('Phase 2', 2)).toHaveValue(
        '50,000.00',
      );
      await reportPage.selectTab('Income');
      await expect(
        reportPage.main.getByLabel('Income name', { exact: true }),
      ).toHaveValue('Social Security');
      await expect(
        reportPage.main.getByLabel('Amount (per year)', { exact: true }),
      ).toHaveValue('24,000.00');
      await expect(
        reportPage.main.getByText(/^\d+(\.\d+)?%$/).first(),
      ).toBeVisible();
    },
  );

  test(
    'shows a run year by year with its working',
    { tag: '@vrt' },
    async () => {
      await reportPage.selectResultsView('Runs');
      await reportPage.openRun(1);
      await reportPage.expandAllYears();
      await reportPage.showWorking();
      await reportPage.scrollToFirstYear();
      await expect(reportPage.main).toMatchThemeScreenshots();
    },
  );
});
