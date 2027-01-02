import type { Page } from '@playwright/test';

import { addE2EInitScripts, expect, test } from './fixtures';
import { AccountPage } from './page-models/account-page';
import { ConfigurationPage } from './page-models/configuration-page';
import type { CustomReportPage } from './page-models/custom-report-page';
import { Navigation } from './page-models/navigation';
import type { ReportsPage } from './page-models/reports-page';
import { ScheduleEditModal } from './page-models/schedule-edit-modal';

test.describe('Reports', () => {
  test.describe.configure({ mode: 'serial' });

  let page: Page;
  let navigation: Navigation;
  let reportsPage: ReportsPage;
  let configurationPage: ConfigurationPage;

  test.beforeEach(async ({ browser }) => {
    // browser.newPage does not inherit the configured context's user agent.
    // Use Actual's fixed demo dates so report screenshots remain reproducible.
    page = await browser.newPage({ userAgent: 'playwright' });
    navigation = new Navigation(page);
    configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    await configurationPage.createTestFile();

    reportsPage = await navigation.goToReportsPage();
    await reportsPage.waitToLoad();
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('loads net worth and cash flow reports', async () => {
    const reports = await reportsPage.getAvailableReportList();

    expect(reports).toEqual([
      'Total Income (YTD)',
      'Total Expenses (YTD)',
      'Avg Per Month',
      'Avg Per Transaction',
      'Net Worth',
      'Cash Flow',
      'This Month',
      'Budget Overview',
      '3-Month Average',
      // Below the fold, but summary cards that match each other render
      // before they are scrolled into view
      'Recent Net Worth Change',
    ]);
    await expect(page).toMatchThemeScreenshots();
  });

  test('resizes number cards with the viewport', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });

    const number = page.locator('[aria-label*="amount:"]').first();
    await expect(number).toBeVisible();
    const numberText = number.locator('span').first();
    const initialFontSize = await numberText.evaluate(
      element => getComputedStyle(element).fontSize,
    );
    await expect(number).toMatchThemeScreenshots();

    await page.setViewportSize({ width: 900, height: 900 });
    await expect(number).toMatchThemeScreenshots();

    await expect
      .poll(() =>
        numberText.evaluate(element => getComputedStyle(element).fontSize),
      )
      .not.toBe(initialFontSize);
  });

  test('summary cards set to match each other share one number size', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });

    const matchedCards = [
      'Total Income (YTD)',
      'Total Expenses (YTD)',
      'Avg Per Month',
    ];
    // Has the shortest number, so on its own it would be the largest
    const otherCard = 'Avg Per Transaction';
    const getFontSizes = (cards: string[]) =>
      Promise.all(
        cards.map(card => reportsPage.getSummaryCardNumberFontSize(card)),
      );
    const getDistinctFontSizes = async (cards: string[]) => [
      ...new Set(await getFontSizes(cards)),
    ];

    // The default dashboard's summary cards all match each other
    await expect
      .poll(() => getDistinctFontSizes([...matchedCards, otherCard]))
      .toHaveLength(1);
    const [matchedFontSize] = await getFontSizes(matchedCards);

    // A card that fits its own number stops following the others, and they
    // are unaffected because it was not the one with the least room
    await reportsPage.selectReportCardMenuItem(otherCard, 'Fit to card');
    await expect
      .poll(async () => (await getFontSizes([otherCard]))[0])
      .toBeGreaterThan(matchedFontSize);
    expect(await getDistinctFontSizes(matchedCards)).toEqual([matchedFontSize]);

    // The matched cards stay equal while they shrink with the window
    await page.setViewportSize({ width: 900, height: 900 });
    await expect
      .poll(async () => {
        const fontSizes = await getDistinctFontSizes(matchedCards);
        return fontSizes.length === 1 && fontSizes[0] < matchedFontSize;
      })
      .toBe(true);

    // Matching again brings the card back to the shared size
    await page.setViewportSize({ width: 1440, height: 900 });
    await reportsPage.selectReportCardMenuItem(otherCard, 'Match other cards');
    await expect
      .poll(() => getDistinctFontSizes([...matchedCards, otherCard]))
      .toEqual([matchedFontSize]);
  });

  test('new summary cards match the number size of other cards', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });

    const existingCard = 'Avg Per Month';
    const newCard = /^Summary/;

    await reportsPage.addWidget('Summary card');

    await expect
      .poll(async () => {
        const [existingFontSize, newFontSize] = await Promise.all([
          reportsPage.getSummaryCardNumberFontSize(existingCard),
          reportsPage.getSummaryCardNumberFontSize(newCard),
        ]);
        return existingFontSize === newFontSize;
      })
      .toBe(true);

    // The new card's own report page shows the mode it started with
    await reportsPage.pageContent
      .getByRole('button', { name: newCard })
      .click();
    await expect(
      page.getByRole('button', { name: 'Match other cards' }),
    ).toBeVisible();
  });

  test('summary cards set to a fixed size use the chosen font size', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });

    const editedCard = 'Total Income (YTD)';
    const otherCard = 'Avg Per Transaction';

    for (const card of [editedCard, otherCard]) {
      await reportsPage.selectReportCardMenuItem(card, 'Fixed size');
    }

    await expect
      .poll(() => reportsPage.getSummaryCardNumberFontSize(editedCard))
      .toBe(32);
    await expect
      .poll(() => reportsPage.getSummaryCardNumberFontSize(otherCard))
      .toBe(32);

    // The size itself is chosen on the card's own report page
    await reportsPage.pageContent
      .getByRole('button', { name: editedCard })
      .click();
    await page.getByLabel('Font size (px)').fill('24');
    await page.getByRole('button', { name: 'Save widget' }).click();
    await expect(
      page.getByText('Dashboard widget successfully saved.'),
    ).toBeVisible();

    reportsPage = await navigation.goToReportsPage();
    await reportsPage.waitToLoad();

    await expect
      .poll(() => reportsPage.getSummaryCardNumberFontSize(editedCard))
      .toBe(24);
    await expect
      .poll(() => reportsPage.getSummaryCardNumberFontSize(otherCard))
      .toBe(32);
  });

  test('right clicking a report card opens context menu', async () => {
    // Anchored so that it does not also match "Recent Net Worth Change"
    await reportsPage.rightClickReportCard(/^Net Worth/);
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Rename' })).toBeVisible();
  });

  test('loads net worth graph and checks visuals', async () => {
    await reportsPage.goToNetWorthPage();
    await expect(page).toMatchThemeScreenshots();
  });

  test('loads cash flow graph and checks visuals', async () => {
    await reportsPage.goToCashFlowPage();
    await expect(page).toMatchThemeScreenshots();
  });

  test('opens the date range picker and checks visuals', async () => {
    await reportsPage.goToNetWorthPage();

    await page.getByTestId('date-range-picker-trigger').click();
    const picker = page.locator('[data-popover]');
    await expect(picker).toMatchThemeScreenshots();

    // Switch to day granularity
    await picker.getByRole('button', { name: 'Day', exact: true }).click();
    await expect(picker).toMatchThemeScreenshots();
  });

  test.describe('balance forecast', () => {
    test.beforeEach(async () => {
      const settingsPage = await navigation.goToSettingsPage();
      await settingsPage.enableExperimentalFeature('Balance Forecast Report');

      reportsPage = await navigation.goToReportsPage();
      await reportsPage.waitToLoad();
      await reportsPage.addWidget('Balance forecast');
      await reportsPage.goToBalanceForecastPage();
    });

    test('loads balance forecast report with monthly granularity', async () => {
      // monthly granularity, auto y axis
      await expect(page).toMatchThemeScreenshots();
    });

    test('switches to daily granularity', async () => {
      // daily granularity, auto y-axis
      await reportsPage.selectForecastGranularity('Daily');
      await expect(page).toMatchThemeScreenshots();
    });

    test('switches to Zero-Based Y-Axis', async () => {
      // monthly granularity, zero-based y-axis
      await reportsPage.selectYAxisBase('Zero-Based');
      await expect(page).toMatchThemeScreenshots();
    });

    test('switches to daily granularity and Zero-Based Y-Axis', async () => {
      // daily granularity, zero-based y-axis
      await reportsPage.selectForecastGranularity('Daily');
      await reportsPage.selectYAxisBase('Zero-Based');
      await expect(page).toMatchThemeScreenshots();
    });

    test('compares named forecast lines and saves them to the dashboard', async () => {
      test.setTimeout(90_000);
      await expect(page.locator('.recharts-line-curve')).toHaveCount(1);
      await page
        .getByRole('button', { name: 'Compare lines', exact: true })
        .click();
      await page
        .getByRole('textbox', { name: 'Line 1 name', exact: true })
        .fill('Checking');

      async function selectAccounts(lineNumber: number, names: string[]) {
        const group = page.getByRole('group', {
          name: `Forecast line ${lineNumber}`,
          exact: true,
        });
        await group
          .getByRole('button', { name: 'Filter', exact: true })
          .click();
        await page
          .getByRole('menu')
          .getByRole('button', { name: 'Account', exact: true })
          .click();
        await page
          .getByRole('textbox', { name: 'Account', exact: true })
          .press('Escape');
        await page.getByRole('button', { name: 'one of', exact: true }).click();
        for (const name of names) {
          await page
            .getByRole('textbox', { name: 'Account', exact: true })
            .click();
          await page.getByRole('option', { name, exact: true }).click();
        }
        await page
          .getByRole('textbox', { name: 'Account', exact: true })
          .press('Escape');
        await page.getByRole('button', { name: 'Apply', exact: true }).click();
        await expect(
          group.getByRole('button', { name: /account/ }),
        ).toBeVisible();
      }

      await expect(page.getByTestId('forecast-contributors')).toHaveCount(0);
      await selectAccounts(1, ['Capital One Checking']);
      await page.getByRole('button', { name: 'Add line', exact: true }).click();
      await page
        .getByRole('textbox', { name: 'Line 2 name', exact: true })
        .fill('Card');
      await selectAccounts(2, ['HSBC']);
      await page.getByRole('button', { name: 'Add line', exact: true }).click();
      await page
        .getByRole('textbox', { name: 'Line 3 name', exact: true })
        .fill('Checking + card');
      await selectAccounts(3, ['Capital One Checking', 'HSBC']);
      await expect(page.locator('.recharts-line-curve')).toHaveCount(3);
      await page.getByRole('button', { name: 'Add line', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Add line', exact: true }),
      ).toBeDisabled();
      await page
        .getByRole('button', { name: 'Remove line 4', exact: true })
        .click();
      await expect(
        page.getByRole('button', { name: 'Add line', exact: true }),
      ).toBeEnabled();
      await page
        .getByRole('button', { name: 'Save widget', exact: true })
        .click();
      await expect(
        page.getByText('Dashboard widget successfully saved.', { exact: true }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: 'Hide line editor', exact: true })
        .click();
      await expect(page.locator('.recharts-line-curve')).toHaveCount(3);
      const summary = page.getByRole('table');
      const endingBalances = await summary
        .locator('tbody tr td:first-of-type')
        .allTextContents();
      const [checking, cardBalance, combined] = endingBalances.map(value =>
        Math.round(Number(value.replaceAll(',', '')) * 100),
      );
      expect(checking).not.toBe(cardBalance);
      expect(combined).toBe(checking + cardBalance);
      const beforeSave = await summary.innerText();
      await page.reload();
      await expect
        .poll(() => page.getByRole('table').innerText())
        .toBe(beforeSave);
      await expect(page.locator('.recharts-line-curve')).toHaveCount(3);
      await expect(page.getByRole('main')).toMatchThemeScreenshots();
      await page
        .getByRole('button', { name: 'Edit lines', exact: true })
        .click();
      await expect(
        page.locator('#forecast-series-editor'),
      ).toMatchThemeScreenshots();
      await page
        .getByRole('button', { name: 'Hide line editor', exact: true })
        .click();
      const widgetUrl = page.url();
      await navigation.goToReportsPage();
      const card = page.getByRole('button').filter({
        has: page.getByRole('heading', { name: /^Balance Forecast/ }),
      });
      await page.locator('.react-grid-item').last().scrollIntoViewIfNeeded();
      await expect(
        card.getByRole('rowheader', { name: 'Checking + card', exact: true }),
      ).toBeVisible();
      await expect(card.locator('.recharts-line-curve')).toHaveCount(3);
      await expect(card).toMatchThemeScreenshots();
      await page.goto(widgetUrl);
      await page
        .getByRole('button', { name: 'Edit lines', exact: true })
        .click();
      await expect(
        page.getByRole('textbox', { name: 'Line 2 name', exact: true }),
      ).toHaveValue('Card');
    });

    test('explains forecast contributors and refreshes after editing a schedule', async () => {
      test.setTimeout(120_000);
      const forecastUrl = page.url();
      const schedulesPage = await navigation.goToSchedulesPage();
      for (const [name, amount] of [
        ['Insurance', 180],
        ['Transport', 120],
        ['Gym', 50],
        ['Subscriptions', 20],
      ] satisfies Array<[string, number]>) {
        const modal = await schedulesPage.addNewSchedule();
        await modal.fill({
          scheduleName: name,
          account: 'Capital One Checking',
          amount,
        });
        await modal.add();
        await expect(modal.locator).not.toBeVisible();
      }
      await page.goto(forecastUrl);

      const breakdown = page.getByTestId('forecast-contributors');
      const outflows = breakdown.getByRole('table', {
        name: 'Scheduled outflows',
      });
      await expect(outflows.getByRole('button')).toHaveCount(5);
      await expect(
        outflows.getByRole('row').filter({ hasText: 'Wedding' }),
      ).toContainText('No account assigned');
      await expect(outflows).toContainText('Other 2 schedules');
      await expect(breakdown).toMatchThemeScreenshots();

      await breakdown
        .getByRole('button', { name: 'Show all', exact: true })
        .click();
      await expect(outflows.getByRole('button')).toHaveCount(7);
      await expect(
        outflows.getByRole('button', { name: 'Subscriptions', exact: true }),
      ).toBeVisible();
      await breakdown.getByRole('button', { name: 'Show top five' }).click();

      const wedding = outflows.getByRole('row').filter({ hasText: 'Wedding' });
      const occurrenceCount = Number(
        await wedding.getByRole('cell').nth(1).innerText(),
      );
      const originalTotal = await wedding.getByRole('cell').last().innerText();
      await wedding
        .getByRole('button', { name: 'Wedding', exact: true })
        .click();
      const editModal = new ScheduleEditModal(
        page.getByTestId('schedule-edit-modal'),
      );
      await expect(editModal.scheduleNameInput).toHaveValue('Wedding');
      await editModal.fill({ amount: 100 });
      await editModal.save();
      await expect(editModal.locator).not.toBeVisible();
      await expect(wedding.getByRole('cell').last()).not.toHaveText(
        originalTotal,
      );
      await expect(wedding.getByRole('cell').last()).toHaveText(
        (-100 * occurrenceCount).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
      );
    });

    test('saves a forecast starting today in both display modes', async () => {
      await page.getByTestId('date-range-picker-trigger').click();
      await page.getByRole('button', { name: 'Next 6 months' }).click();
      await page.keyboard.press('Escape');
      const startToday = page.getByRole('button', {
        name: 'Start today',
        exact: true,
      });
      await expect(startToday).toHaveAttribute('aria-pressed', 'false');
      await startToday.click();
      await expect(startToday).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('date-range-picker-trigger')).toContainText(
        '01/01/2017',
      );
      await expect(page.getByTestId('date-range-picker-trigger')).toContainText(
        '06/30/2017',
      );
      await expect(page.getByText('Ending Balance: 2017-06-30')).toBeVisible();
      await expect(
        page.getByText('This range moves forward from today.', {
          exact: false,
        }),
      ).toBeVisible();
      await expect(
        page.getByText('Current month', { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('main')).toMatchThemeScreenshots();

      await reportsPage.selectForecastGranularity('Daily');
      await expect(
        page.getByText('Today · Jan 1', { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('main')).toMatchThemeScreenshots();
      await page.getByRole('button', { name: 'Save widget' }).click();
      const reportUrl = page.url();
      reportsPage = await navigation.goToReportsPage();
      await page
        .getByTestId('reports-page')
        .locator('.react-grid-item')
        .last()
        .scrollIntoViewIfNeeded();
      const card = page.getByRole('button', { name: /^Balance Forecast/ });
      await expect(card).toContainText('From today: 2017-01-01 – 2017-06-30');
      await expect(card).toContainText('2017-06-30');
      const todayMarker = card.locator(
        '.recharts-reference-line-line[stroke-dasharray="4 4"]',
      );
      await expect(todayMarker).toHaveAttribute('x', '2017-01-01');
      await expect
        .poll(() =>
          todayMarker.evaluate(marker => marker.getBoundingClientRect().height),
        )
        .toBeGreaterThan(0);
      await card.click();
      await expect(page).toHaveURL(reportUrl);
      await expect(startToday).toHaveAttribute('aria-pressed', 'true');
      await expect(
        page.getByRole('button', { name: 'Daily', exact: true }),
      ).toBeVisible();

      await page.getByTestId('date-range-picker-trigger').click();
      await page.getByRole('button', { name: 'Next 3 months' }).click();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('date-range-picker-trigger')).toContainText(
        '03/31/2017',
      );
      await page
        .getByRole('button', { name: 'Compare lines', exact: true })
        .click();
      await page.getByRole('button', { name: 'Add line', exact: true }).click();
      await page
        .getByRole('button', { name: 'Hide line editor', exact: true })
        .click();
      await page.getByTestId('date-range-picker-trigger').click();
      await page
        .getByRole('button', { name: 'Next 6 months', exact: true })
        .click();
      await page.keyboard.press('Escape');
      await expect(startToday).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('date-range-picker-trigger')).toContainText(
        '06/30/2017',
      );
      await expect(page.locator('.recharts-line-curve')).toHaveCount(2);
      const savedNotification = page.getByText(
        'Dashboard widget successfully saved.',
        { exact: true },
      );
      if (await savedNotification.isVisible()) {
        await page.getByRole('button', { name: 'Close', exact: true }).click();
      }
      await page
        .getByRole('button', { name: 'Save widget', exact: true })
        .click();
      await expect(savedNotification).toBeVisible();
      await page.reload();
      await expect(startToday).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('date-range-picker-trigger')).toContainText(
        '06/30/2017',
      );
      await expect(page.locator('.recharts-line-curve')).toHaveCount(2);
      await startToday.click();
      await expect(startToday).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('date-range-picker-trigger')).toContainText(
        'Jan 2017',
      );

      await startToday.click();
      await page.getByTestId('date-range-picker-trigger').click();
      await page.getByRole('button', { name: 'Month', exact: true }).click();
      await page
        .getByRole('button', { name: 'February 2017', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'March 2017', exact: true })
        .click();
      await page.keyboard.press('Escape');
      await expect(startToday).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('date-range-picker-trigger')).toContainText(
        'Feb 2017',
      );
    });

    test('loads tracking budget forecast report', async () => {
      const settingsPage = await navigation.goToSettingsPage();
      await settingsPage.useBudgetType('Tracking');

      const budgetPage = await navigation.goToBudgetPage();
      await budgetPage.goToNextMonth();
      await budgetPage.setBudgetedAmount('Food', '1200', 0);
      await budgetPage.goToNextMonth();
      await budgetPage.setBudgetedAmount('Food', '1200', 0);
      await budgetPage.goToNextMonth();
      await budgetPage.setBudgetedAmount('Food', '1200', 0);

      reportsPage = await navigation.goToReportsPage();
      await reportsPage.waitToLoad();
      await reportsPage.goToBalanceForecastPage();
      await reportsPage.selectForecastSource('Tracking budget');

      await expect(
        page.getByRole('button', { name: 'Start today', exact: true }),
      ).toHaveCount(0);

      await expect(page).toMatchThemeScreenshots();
    });
  });

  test.describe('custom reports', () => {
    let customReportPage: CustomReportPage;

    test.beforeEach(async () => {
      customReportPage = await reportsPage.goToCustomReportPage();
      await page.addStyleTag({
        content: '[role="tooltip"] { display: none !important; }',
      });
    });

    test('splits transactions into exact tag buckets and scopes them', async () => {
      test.setTimeout(90_000);
      const settingsPage = await navigation.goToSettingsPage();
      await settingsPage.goToSection('Tags');
      await page
        .getByRole('button', { name: 'Add new tag', exact: true })
        .click();
      for (const tag of ['red', 'circle']) {
        await page.getByPlaceholder('New tag', { exact: true }).fill(tag);
        await page.getByTestId('new-tag').getByTestId('add-button').click();
        await expect(page.getByText(`#${tag}`, { exact: true })).toBeVisible();
      }

      const accountPage = await navigation.goToAccountPage(
        'Capital One Checking',
      );
      await accountPage.createSingleTransaction({
        debit: '10.00',
        payee: 'Kroger',
        notes: '#red',
        category: 'Food',
      });
      await accountPage.createSingleTransaction({
        debit: '20.00',
        payee: 'Kroger',
        notes: '#circle',
        category: 'Food',
      });
      await accountPage.createSingleTransaction({
        debit: '30.00',
        payee: 'Kroger',
        notes: '#red #circle',
        category: 'Food',
      });

      reportsPage = await navigation.goToReportsPage();
      await reportsPage.waitToLoad();
      customReportPage = await reportsPage.goToCustomReportPage();

      const splitRow = page.getByText('Split:', { exact: true }).locator('..');
      await splitRow.getByRole('button').click();
      await page.getByRole('button', { name: 'Tag', exact: true }).click();
      await customReportPage.selectViz('Data Table');

      await expect(page.getByText('#red', { exact: true })).toBeVisible();
      await expect(page.getByText('#circle', { exact: true })).toBeVisible();
      await expect(
        page.getByText('#circle + #red', { exact: true }),
      ).toBeVisible();
      await expect(page.getByTestId('report-row-#circle + #red')).toContainText(
        '-30.00',
      );

      await page.getByRole('button', { name: 'Tag scope: All tags' }).click();
      const tagScopePopover = page.locator('[data-popover]');
      await expect(tagScopePopover).toMatchThemeScreenshots();
      await page.keyboard.press('Escape');
      const typeRow = page.getByText('Type:', { exact: true }).locator('..');
      await expect(splitRow).toMatchThemeScreenshots();

      await page
        .getByTestId('report-row-#circle + #red')
        .getByText('-30.00', { exact: true })
        .click();
      await page.waitForURL('**/accounts');

      const drilldownAccountPage = new AccountPage(page);
      await expect(
        drilldownAccountPage.transactionTable
          .getByTestId('notes')
          .filter({ hasText: '#red #circle' }),
      ).toHaveCount(1);
      const visibleTagNotes = (
        await drilldownAccountPage.transactionTable
          .getByTestId('notes')
          .allTextContents()
      ).filter(note => note.includes('#'));
      expect(visibleTagNotes).toEqual(['#red #circle']);

      await page.goBack();
      await page.getByTestId('reports-page').waitFor();
      await splitRow.getByRole('button').click();
      await page.getByRole('button', { name: 'Tag', exact: true }).click();
      await customReportPage.selectViz('Data Table');
      await page.getByRole('button', { name: 'Tag scope: All tags' }).click();
      const scopedTagPopover = page.getByTestId('tag-scope-popover');
      await scopedTagPopover
        .getByRole('textbox', { name: 'Search tags' })
        .fill('red');
      await scopedTagPopover
        .getByRole('button', { name: '#red', exact: true })
        .click();
      await expect(
        scopedTagPopover.locator('button').filter({ hasText: '#red' }),
      ).toBeVisible();
      await scopedTagPopover.getByRole('button', { name: 'Apply' }).click();

      await expect(
        page.getByRole('button', { name: 'Tag scope: #red' }),
      ).toBeVisible();
      await expect(page.getByTestId('report-row-#red')).toContainText('-40.00');
      await expect(
        page.getByText('#circle + #red', { exact: true }),
      ).not.toBeVisible();

      await typeRow
        .getByRole('button', { name: 'Payment', exact: true })
        .click();
      await page.getByRole('button', { name: 'Budgeted', exact: true }).click();
      await expect(splitRow.getByRole('button')).toHaveText('Category');
    });

    test('warns about missing scoped tags without transaction filters', async () => {
      await page.evaluate(() => {
        sessionStorage.setItem('url', window.location.pathname);
        sessionStorage.setItem(
          'report',
          JSON.stringify({
            groupBy: 'Tag',
            tagScope: { mode: 'selected', tagIds: ['deleted-tag-id'] },
            conditions: [],
          }),
        );
      });
      await page.reload();

      const warning = page.getByText(/non-existing filter or tag/);
      await expect(warning).toBeVisible();

      const splitRow = page.getByText('Split:', { exact: true }).locator('..');
      await splitRow.getByRole('button', { name: 'Tag', exact: true }).click();
      await page.getByRole('button', { name: 'Category', exact: true }).click();
      await expect(warning).not.toBeVisible();
    });

    test('Switches to Data Table and checks the visuals', async () => {
      await customReportPage.selectMode('time');
      await customReportPage.selectViz('Data Table');
      await expect(page).toMatchThemeScreenshots();
    });

    test('Switches to Bar Graph and checks the visuals', async () => {
      await customReportPage.selectMode('time');
      await customReportPage.selectViz('Bar Graph');
      await expect(page).toMatchThemeScreenshots();
    });

    test('Switches to Line Graph and checks the visuals', async () => {
      await customReportPage.selectMode('time');
      await customReportPage.selectViz('Line Graph');
      await expect(page).toMatchThemeScreenshots();
    });

    test('Switches to Area Graph and checks the visuals', async () => {
      await customReportPage.selectMode('total');
      await customReportPage.selectViz('Area Graph');
      await expect(page).toMatchThemeScreenshots();
    });

    test('Switches to Donut Graph and checks the visuals', async () => {
      await customReportPage.selectMode('total');
      await customReportPage.selectViz('Donut Graph');
      await expect(page).toMatchThemeScreenshots();
    });

    test('Validates that "show legend" button shows the legend side-bar', async () => {
      await customReportPage.selectViz('Bar Graph');
      await customReportPage.showLegendButton.click();
      await expect(page).toMatchThemeScreenshots();

      await customReportPage.showLegendButton.click();
    });

    ['Bar Graph', 'Line Graph'].forEach(graph => {
      test(`${graph} keeps its height when the legend needs scrolling`, async () => {
        await page.setViewportSize({ width: 1280, height: 700 });
        await customReportPage.selectMode('time');
        await customReportPage.selectViz(graph);
        await page
          .getByRole('button', { name: 'Options', exact: true })
          .click();
        await page
          .getByRole('button', { name: 'Show empty rows', exact: true })
          .click();
        await page.keyboard.press('Escape');

        const content = page.locator('#custom-report-content');
        const chart = content.locator('.recharts-wrapper');
        await expect(chart).toBeVisible();
        const originalHeight = await chart.evaluate(el => el.clientHeight);

        await customReportPage.showSummaryButton.click();
        await customReportPage.showLegendButton.click();

        await expect
          .poll(() => chart.evaluate(el => el.clientHeight))
          .toBe(originalHeight);
        const legend = content
          .getByText('Category', { exact: true })
          .locator('..');
        await expect
          .poll(() => legend.evaluate(el => el.scrollHeight > el.clientHeight))
          .toBe(true);
        await legend.hover();
        await page.mouse.wheel(0, 500);
        await expect
          .poll(() => legend.evaluate(el => el.scrollTop))
          .toBeGreaterThan(0);
        await expect
          .poll(() => chart.evaluate(el => el.clientHeight))
          .toBe(originalHeight);
      });
    });

    test('Validates that "show summary" button shows the summary', async () => {
      await customReportPage.selectViz('Bar Graph');
      await customReportPage.showSummaryButton.click();
      await expect(page).toMatchThemeScreenshots();

      await customReportPage.showSummaryButton.click();
    });

    test('Validates that "show labels" button shows the labels', async () => {
      await customReportPage.selectViz('Bar Graph');
      await customReportPage.showLabelsButton.click();
      await expect(page).toMatchThemeScreenshots();

      await customReportPage.showLabelsButton.click();
    });
  });
});

test.describe('Budget analysis', () => {
  test('shows average lines for a single category and saves the option', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    const configurationPage = new ConfigurationPage(page);
    const navigation = new Navigation(page);

    await addE2EInitScripts(page);
    await page.goto('/');
    await configurationPage.createTestFile();

    const settingsPage = await navigation.goToSettingsPage();
    await settingsPage.enableExperimentalFeature('Budget Analysis Report');

    let reportsPage = await navigation.goToReportsPage();
    await reportsPage.waitToLoad();
    await reportsPage.addWidget('Budget analysis');
    reportsPage = await reportsPage.goToBudgetAnalysisPage();

    const averageLines = page.locator('.recharts-reference-line-line');
    const averageBudgeted = page.getByText('Average budgeted:', {
      exact: true,
    });
    const averageSpent = page.getByText('Average spent:', { exact: true });
    const averageDifference = page.getByText('Average difference:', {
      exact: true,
    });

    await expect(averageBudgeted).toBeVisible();
    await expect(averageSpent).toBeVisible();
    await expect(averageDifference).toBeVisible();
    await expect(averageLines).toHaveCount(3);

    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page
      .getByTestId('filters-select-tooltip')
      .getByRole('button', { name: 'Category', exact: true })
      .click();
    const filterMenu = page.getByTestId('filters-menu-tooltip');
    await filterMenu.getByRole('button', { name: 'is', exact: true }).click();
    await filterMenu.getByRole('textbox').fill('Power');
    await page.getByRole('option', { name: 'Power', exact: true }).click();
    await filterMenu
      .getByRole('button', { name: 'Apply', exact: true })
      .click();

    await expect(page.getByText(/category is Power/)).toBeVisible();
    await expect(averageLines).toHaveCount(3);

    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await page
      .getByRole('button', { name: 'Show average lines', exact: true })
      .click();
    await page.keyboard.press('Escape');
    await expect(averageLines).toHaveCount(0);

    const savedNotification = page.getByText(
      'Dashboard widget successfully saved.',
      { exact: true },
    );
    await page
      .getByRole('button', { name: 'Save widget', exact: true })
      .click();
    await expect(savedNotification).toBeVisible();

    await page.reload();
    await expect(averageDifference).toBeVisible();
    await expect(page.getByText(/category is Power/)).toBeVisible();
    await expect(averageLines).toHaveCount(0);

    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await page
      .getByRole('button', { name: 'Show average lines', exact: true })
      .click();
    await page.keyboard.press('Escape');
    await expect(averageLines).toHaveCount(3);
    await page
      .getByRole('button', { name: 'Save widget', exact: true })
      .click();
    await expect(savedNotification).toBeVisible();

    await page.reload();
    await expect(averageDifference).toBeVisible();
    await expect(averageLines).toHaveCount(3);

    reportsPage = await navigation.goToReportsPage();
    await reportsPage.waitToLoad();
    const card = await reportsPage.getDashboardCard(/^Budget Analysis$/);
    await expect(card.locator('.recharts-reference-line-line')).toHaveCount(3);
  });
});

async function openSpendingReport(page: Page, firstDate = '02/01/2024') {
  const configurationPage = new ConfigurationPage(page);
  const navigation = new Navigation(page);
  await page.goto('/');
  await configurationPage.startFresh();

  const account = await navigation.createAccount({
    name: 'Checking',
    balance: 0,
  });
  for (const [date, debit] of [
    [firstDate, '340.00'],
    ['03/15/2026', '300.00'],
    ['07/02/2026', '200.00'],
    ['11/01/2026', '180.00'],
  ]) {
    await account.enterSingleTransaction({ payee: 'Groceries', debit });
    const dateCell = account.newTransactionRow.getByTestId('date');
    await dateCell.click();
    const dateInput = dateCell.getByRole('textbox');
    await dateInput.fill(date);
    await dateInput.press('Tab');
    await account.addEnteredTransaction();
  }

  const reports = await navigation.goToReportsPage();
  await reports.waitToLoad();
  const report = await reports.goToCustomReportPage();
  await report.selectMode('time');
  await report.selectViz('Stacked Bar Graph');
  await page
    .getByRole('button', { name: 'Last 6 months', exact: true })
    .click();
  await page.getByRole('button', { name: 'All time', exact: true }).click();
  await report.showSummaryButton.click();

  return {
    navigation,
    report,
    total: page.getByText('TOTAL SPENDING', { exact: true }).locator('..'),
    average: page.getByText('AVERAGE SPENDING', { exact: true }).locator('..'),
    tableAverage: page
      .getByTestId('report-row-Totals')
      .locator(':scope > div > div:last-child'),
  };
}

async function addReportDateFilter(
  page: Page,
  operator: string,
  ...dates: string[]
) {
  const filter = page
    .getByRole('button', { name: /Unsaved report/ })
    .locator('../..')
    .getByRole('button', { name: '', exact: true });
  await filter.click();
  await page
    .getByTestId('filters-select-tooltip')
    .getByRole('button', { name: 'Date', exact: true })
    .click();
  const menu = page.getByTestId('filters-menu-tooltip');
  await menu.getByRole('button', { name: operator, exact: true }).click();
  const inputs = menu.getByRole('textbox');
  for (const [index, date] of dates.entries()) {
    const input = inputs.nth(index);
    await input.fill(date);
    await input.blur();
  }
  await menu.getByRole('button', { name: 'Apply', exact: true }).click();
}

test('uses filtered months for average spending in a custom report', async ({
  page,
}) => {
  const { report, total, average, tableAverage } =
    await openSpendingReport(page);
  await expect(total).toContainText('-1,020.00');
  await expect(average).toContainText('-30.00');

  await addReportDateFilter(page, 'is between', '03/15/2026', '07/02/2026');

  await expect(total).toContainText('-500.00');
  // The two partial boundary months and the three empty months all count.
  await expect(average).toContainText('-100.00');

  await report.selectViz('Data Table');
  const tableTotals = page.getByTestId('report-row-Totals');
  await expect(tableTotals.getByText('-500.00', { exact: true })).toBeVisible();
  await expect(tableAverage).toHaveText('-100.00');
  await expect(average).toContainText('-100.00');
});

test('shows a zero average when a date filter is outside the report range', async ({
  page,
}) => {
  const { report, total, average, tableAverage } =
    await openSpendingReport(page);
  await addReportDateFilter(page, 'is less than', '01/01/2020');

  await expect(total).toContainText('0.00');
  await expect(average).toContainText('0.00');

  await report.selectViz('Data Table');
  await expect(tableAverage).toHaveText('0.00');
});

test('uses filtered quarters for average spending in a custom report and its dashboard widget', async ({
  page,
}) => {
  const { navigation, report, total, average, tableAverage } =
    await openSpendingReport(page, '10/01/2025');
  await report.pageContent
    .getByRole('button', { name: 'Monthly', exact: true })
    .click();
  await page.getByRole('button', { name: 'Quarterly', exact: true }).click();
  await expect(average).toContainText('-204.00');

  await addReportDateFilter(page, 'is between', '07/01/2026', '09/30/2026');
  await expect(total).toContainText('-200.00');
  await expect(average).toContainText('-200.00');

  await report.selectViz('Data Table');
  await expect(tableAverage).toHaveText('-200.00');

  const reportName = 'Quarterly spending';
  await page.getByRole('button', { name: /Unsaved report/ }).click();
  await page.getByRole('button', { name: 'Save new report' }).click();
  await page.getByRole('textbox', { name: 'Report Name' }).fill(reportName);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: reportName })).toBeVisible();
  const dashboard = await navigation.goToReportsPage();
  const widget = dashboard.pageContent.locator('.react-grid-item').last();
  await widget.scrollIntoViewIfNeeded();
  await expect(widget.getByRole('heading', { name: reportName })).toBeVisible();
  await expect(widget.locator(tableAverage)).toHaveText('-200.00');
});

for (const { interval, firstDate, from, to, spending, averageSpending } of [
  {
    interval: 'Yearly',
    firstDate: '10/01/2025',
    from: '07/01/2026',
    to: '09/30/2026',
    spending: '-200.00',
    averageSpending: '-200.00',
  },
  {
    interval: 'Weekly',
    firstDate: '10/01/2025',
    from: '06/28/2026',
    to: '07/06/2026',
    spending: '-200.00',
    averageSpending: '-100.00',
  },
  {
    interval: 'Daily',
    firstDate: '01/02/2017',
    from: '01/02/2017',
    to: '01/03/2017',
    spending: '-340.00',
    averageSpending: '-170.00',
  },
]) {
  test(`uses date filters for ${interval.toLowerCase()} average spending in a custom report`, async ({
    page,
  }) => {
    const { report, total, average, tableAverage } = await openSpendingReport(
      page,
      firstDate,
    );
    await report.pageContent
      .getByRole('button', { name: 'Monthly', exact: true })
      .click();
    await page.getByRole('button', { name: interval, exact: true }).click();
    await addReportDateFilter(page, 'is between', from, to);
    await expect(total).toContainText(spending);
    await expect(average).toContainText(averageSpending);

    await report.selectViz('Data Table');
    await expect(tableAverage).toHaveText(averageSpending);
  });
}

test.describe('Reports without transactions', () => {
  let page: Page;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('creates a custom report in an empty budget', async () => {
    const pageErrors: Error[] = [];
    page.on('pageerror', error => pageErrors.push(error));

    const configurationPage = new ConfigurationPage(page);
    const navigation = new Navigation(page);

    await page.goto('/');
    await configurationPage.startFresh();

    const reportsPage = await navigation.goToReportsPage();
    await reportsPage.waitToLoad();
    const customReportPage = await reportsPage.goToCustomReportPage();

    await expect(page).toHaveURL(/\/reports\/custom/);
    await expect(
      customReportPage.pageContent.getByRole('button', {
        name: 'Total',
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      customReportPage.pageContent.getByRole('button', {
        name: 'Time',
        exact: true,
      }),
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
