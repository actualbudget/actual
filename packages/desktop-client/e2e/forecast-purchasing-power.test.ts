import { expect, test } from './fixtures';
import { Navigation } from './page-models/navigation';

test('shows purchasing power and preserves the nominal forecast in a saved widget', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Try the demo', exact: true }).click();
  const budget = page.getByTestId('budget-table');
  const demoFile = page.getByRole('row', { name: /Test Budget/ });
  // Demo creation can land on the files screen instead of opening the budget.
  await expect(budget.or(demoFile).first()).toBeVisible({ timeout: 30_000 });
  if (await demoFile.isVisible()) {
    await demoFile.getByText('Test Budget', { exact: true }).click();
  }
  await expect(budget).toBeVisible();
  const navigation = new Navigation(page);
  const settings = await navigation.goToSettingsPage();
  await settings.enableExperimentalFeature('Balance Forecast Report');
  const dashboard = await navigation.goToReportsPage();
  await dashboard.waitToLoad();
  await dashboard.addWidget('Balance forecast');
  const report = await dashboard.goToBalanceForecastPage();

  const nominalEnding = page
    .getByText('Ending Balance:', { exact: false })
    .first();
  await expect(nominalEnding).toBeVisible();
  await page.getByRole('button', { name: 'Inflation', exact: true }).click();
  await page.getByLabel('Anchor date').fill('2017-01-01');
  const rate = page.getByLabel('Annual inflation (%)');
  await rate.fill('101');
  const apply = page.getByRole('button', { name: 'Show purchasing power' });
  await apply.click();
  await expect(page.getByRole('alert')).toContainText('from 0% to 100%');
  await expect(nominalEnding).toBeVisible();

  await rate.fill('3');
  await apply.click();
  const caption = page.getByText(
    'Purchasing power in 2017-01-01 money at 3% annual inflation',
  );
  await expect(caption).toBeVisible();
  await expect(
    page.getByText('Nominal ending balance:', { exact: false }),
  ).toBeVisible();
  await expect(page.getByTestId('forecast-contributors')).toContainText(
    'Amounts below are nominal, before adjusting for inflation.',
  );
  await expect(report.pageContent).toMatchThemeScreenshots();

  const save = async () => {
    await page.getByRole('button', { name: 'Save widget' }).click();
    await expect(
      page.getByText('Dashboard widget successfully saved.'),
    ).toBeVisible();
  };
  await save();
  const reportUrl = page.url();
  const savedDashboard = await navigation.goToReportsPage();
  const card = await savedDashboard.getDashboardCard(/^Balance Forecast/i);
  await expect(card).toContainText('Purchasing power:');
  await expect(card).not.toContainText('annual inflation');
  await expect(card.locator('.recharts-line-curve')).toBeVisible();
  await page.goto(reportUrl);
  await expect(caption).toBeVisible();
  await page.getByRole('button', { name: 'Inflation', exact: true }).click();
  await expect(rate).toHaveValue('3');
  await page.getByRole('button', { name: 'Show nominal balances' }).click();
  await expect(nominalEnding).toBeVisible();
  await expect(caption).not.toBeVisible();
  await save();
  await page.reload();
  await expect(nominalEnding).toBeVisible();
  await expect(caption).not.toBeVisible();

  const range = page.getByTestId('date-range-picker-trigger');
  await range.click();
  await page.getByRole('button', { name: 'All future', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(range).toContainText('Jan 2017 – Dec 2021');

  await page.getByRole('button', { name: 'Start today', exact: true }).click();
  await range.click();
  await page.getByRole('button', { name: 'Next 5 years', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(range).toContainText('12/31/2021');

  await page.getByRole('button', { name: 'Inflation', exact: true }).click();
  await page.getByLabel('Anchor date').fill('2066-12-01');
  await rate.fill('100');
  await apply.click();
  const outOfRange = page.getByText(
    'Showing nominal balances because the adjusted amounts are too large.',
    { exact: false },
  );
  await expect(outOfRange).toBeVisible();
  await save();
  await page.reload();
  await expect(outOfRange).toBeVisible();
  await expect(nominalEnding).toBeVisible();
  await page.getByRole('button', { name: 'Inflation', exact: true }).click();
  await page.getByRole('button', { name: 'Show nominal balances' }).click();
  await expect(outOfRange).not.toBeVisible();
});
