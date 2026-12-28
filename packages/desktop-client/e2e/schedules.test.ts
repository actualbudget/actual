import type { Page } from '@playwright/test';
import { format, getDaysInMonth, parse } from 'date-fns';

import { expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';
import type { SchedulesPage } from './page-models/schedules-page';

test.describe('Schedules', () => {
  let page: Page;
  let navigation: Navigation;
  let schedulesPage: SchedulesPage;
  let configurationPage: ConfigurationPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    navigation = new Navigation(page);
    configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    await configurationPage.createTestFile();

    schedulesPage = await navigation.goToSchedulesPage();
  });

  test.afterEach(async () => {
    await page?.close();
  });

  async function addWeeklyHomeDepotSchedule() {
    const scheduleEditModal = await schedulesPage.addNewSchedule();
    await scheduleEditModal.fill({
      payee: 'Home Depot',
      account: 'HSBC',
      amount: 25,
    });
    await scheduleEditModal.locator
      .getByRole('checkbox', { name: 'Repeats' })
      .check();
    await scheduleEditModal.locator
      .getByRole('button', { name: 'Every month on the 1st' })
      .click();
    // The start date calendar opens with the picker and covers the controls
    await page.getByRole('textbox', { name: 'From' }).press('Enter');
    await page.getByRole('button', { name: 'Months' }).click();
    await page.getByRole('button', { name: 'Weeks' }).click();
    await page.getByRole('button', { name: 'Apply' }).click();
    await scheduleEditModal.add();
  }

  test('finds schedules from the page menu', async () => {
    await page.getByRole('button', { name: 'Menu' }).first().click();
    await page.getByRole('button', { name: 'Find schedules' }).click();
    await expect(
      page.getByRole('heading', { name: 'Found Schedules' }),
    ).toBeVisible();
  });

  test('checks the page visuals', async () => {
    await expect(page).toMatchThemeScreenshots();
  });

  test('creates a new schedule, posts the transaction and later completes it', async () => {
    const scheduleEditModal = await schedulesPage.addNewSchedule();
    await scheduleEditModal.fill({
      payee: 'Home Depot',
      account: 'HSBC',
      amount: 25,
    });
    await scheduleEditModal.add();

    const schedule = schedulesPage.getNthSchedule(2);
    await expect(schedule.payee).toHaveText('Home Depot');
    await expect(schedule.account).toHaveText('HSBC');
    await expect(schedule.amount).toHaveText('~25.00');
    await expect(schedule.status).toHaveText('Due');
    await expect(page).toMatchThemeScreenshots();

    await schedulesPage.postNthSchedule(2);
    await expect(schedulesPage.getNthSchedule(2).status).toHaveText('Paid');
    await expect(page).toMatchThemeScreenshots();

    // Go to transactions page
    const accountPage = await navigation.goToAccountPage('HSBC');
    const transaction = accountPage.getNthTransaction(0);
    await expect(transaction.payee).toHaveText('Home Depot');
    await expect(transaction.category).toHaveText('Categorize');
    await expect(transaction.debit).toHaveText('25.00');
    await expect(transaction.credit).toHaveText('');

    const icon = transaction.payee.getByTestId('schedule-icon');
    await icon.hover();
    await expect(page).toMatchThemeScreenshots();

    // go to rules page
    const rulesPage = await navigation.goToRulesPage();
    await rulesPage.searchFor('Home Depot');
    const rule = rulesPage.getNthRule(0);
    await expect(rule.actions).toHaveText([
      'link schedule Home Depot (2017-01-01)',
    ]);
    await expect(rule.conditions).toHaveText([
      'payee is Home Depot',
      'and account is HSBC',
      'and date is approx Every month on the 1st',
      'and amount is approx -25.00',
    ]);

    // Go back to schedules page
    await navigation.goToSchedulesPage();
    await schedulesPage.completeNthSchedule(2);
    await expect(schedulesPage.getNthScheduleRow(4)).toHaveText(
      'Show completed schedules',
    );
    await expect(page).toMatchThemeScreenshots();
  });

  test('sorts schedules by date above posted transactions', async () => {
    await navigation.goToBudgetPage();
    await navigation.createAccount({
      name: 'Schedule sort',
      offBudget: false,
      balance: 100,
    });
    await page.evaluate(async () => {
      const accounts = await window.$send('accounts-get');
      const account = accounts.find(({ name }) => name === 'Schedule sort');
      if (!account) {
        throw new Error('Schedule sort account was not created');
      }
      await window.$send('transactions-batch-update', {
        added: [
          {
            id: crypto.randomUUID(),
            account: account.id,
            date: '2016-12-31',
            amount: -100,
            notes: 'Before the schedules',
          },
          {
            id: crypto.randomUUID(),
            account: account.id,
            date: '2017-01-03',
            amount: -200,
            notes: 'After the schedules',
          },
        ],
      });
      for (const [date, amount] of [
        ['2017-01-01', -2500],
        ['2017-01-02', -5000],
      ] as const) {
        await window.$send('schedule/create', {
          schedule: { posts_transaction: false, custom_upcoming_length: 7 },
          conditions: [
            { field: 'account', op: 'is', value: account.id },
            { field: 'date', op: 'is', value: date },
            { field: 'amount', op: 'is', value: amount },
          ],
        });
      }
    });

    const accountPage = await navigation.goToAccountPage('Schedule sort');
    await accountPage.setTransactionColumnVisibility('balance', true);
    const dateHeader = page.getByRole('button', { name: 'Date', exact: true });
    await expect(accountPage.transactionTableRow).toHaveCount(5);
    await expect(accountPage.getNthTransaction(0).debit).toHaveText('50.00');
    await expect(accountPage.getNthTransaction(1).debit).toHaveText('25.00');
    await dateHeader.click();
    await dateHeader.click();

    await expect(accountPage.getNthTransaction(0).debit).toHaveText('25.00');
    await expect(accountPage.getNthTransaction(1).debit).toHaveText('50.00');
    await expect(accountPage.getNthTransaction(2).notes).toHaveText(
      'Before the schedules',
    );
    await expect(accountPage.getNthTransaction(3).payee).toHaveText(
      'Starting Balance',
    );
    await expect(accountPage.getNthTransaction(4).notes).toHaveText(
      'After the schedules',
    );
    await expect(accountPage.getNthTransaction(0).balance).toHaveText('72.00');
    await expect(accountPage.getNthTransaction(1).balance).toHaveText('22.00');

    await dateHeader.click();
    await expect(accountPage.getNthTransaction(0).debit).toHaveText('50.00');
    await expect(accountPage.getNthTransaction(1).debit).toHaveText('25.00');
  });

  test('reverses same-date schedules while keeping them above posted rows', async () => {
    await navigation.goToBudgetPage();
    await navigation.createAccount({
      name: 'Same-date schedules',
      offBudget: false,
      balance: 100,
    });
    await page.evaluate(async () => {
      const accounts = await window.$send('accounts-get');
      const account = accounts.find(
        ({ name }) => name === 'Same-date schedules',
      );
      if (!account) {
        throw new Error('Same-date schedules account was not created');
      }
      for (const amount of [-1000, -2000, -3000]) {
        await window.$send('schedule/create', {
          schedule: { posts_transaction: false, custom_upcoming_length: 7 },
          conditions: [
            { field: 'account', op: 'is', value: account.id },
            { field: 'date', op: 'is', value: '2017-01-01' },
            { field: 'amount', op: 'is', value: amount },
          ],
        });
      }
    });

    const accountPage = await navigation.goToAccountPage('Same-date schedules');
    const previewDebits = async () =>
      Promise.all(
        [0, 1, 2].map(index =>
          accountPage.getNthTransaction(index).debit.innerText(),
        ),
      );
    await expect(accountPage.transactionTableRow).toHaveCount(4);
    const descending = await previewDebits();
    expect([...descending].sort()).toEqual(['10.00', '20.00', '30.00']);
    await expect(accountPage.getNthTransaction(3).payee).toHaveText(
      'Starting Balance',
    );

    const dateHeader = page.getByRole('button', { name: 'Date', exact: true });
    await dateHeader.click();
    await dateHeader.click();
    await expect.poll(previewDebits).toEqual([...descending].reverse());
    await expect(accountPage.getNthTransaction(3).payee).toHaveText(
      'Starting Balance',
    );

    await dateHeader.click();
    await expect.poll(previewDebits).toEqual(descending);
  });

  test('clamps day 31 to the last day of shorter months', async () => {
    const scheduleEditModal = await schedulesPage.addNewSchedule();
    await scheduleEditModal.fill({
      payee: 'Home Depot',
      account: 'HSBC',
      amount: 25,
    });

    const popover = await scheduleEditModal.openRecurringPicker();
    await scheduleEditModal.addSpecificDays(popover);

    const daySelect = popover.getByRole('button', { name: '1', exact: true });
    await daySelect.click();
    await page
      .getByRole('menu')
      .getByRole('button', { name: '31', exact: true })
      .click();

    await expect(
      popover.getByText(
        'Months without this day will use the last day of that month.',
      ),
    ).toBeVisible();

    await expect
      .poll(async () => {
        const previewDates =
          (await popover.innerText()).match(/\d{1,2}\/\d{1,2}\/\d{4}/g) ?? [];

        return (
          previewDates.length === 4 &&
          previewDates.every(value => {
            const date = parse(value, 'M/d/yyyy', new Date());

            return date.getDate() === getDaysInMonth(date);
          })
        );
      })
      .toBe(true);

    await expect(popover).toMatchThemeScreenshots();
  });

  test('clamps day 30 to the last day of February in a count-limited schedule', async () => {
    const now = new Date();
    let start = new Date(now.getFullYear(), 11, 1);
    if (start < now) {
      start = new Date(now.getFullYear() + 1, 11, 1);
    }
    const startYear = start.getFullYear();
    const februaryDays = getDaysInMonth(new Date(startYear + 1, 1, 1));
    const expectedDates = [
      `12/30/${startYear}`,
      `1/30/${startYear + 1}`,
      `2/${februaryDays}/${startYear + 1}`,
      `3/30/${startYear + 1}`,
    ];

    const scheduleEditModal = await schedulesPage.addNewSchedule();
    await scheduleEditModal.fill({
      payee: 'Home Depot',
      account: 'HSBC',
      amount: 25,
    });

    const popover = await scheduleEditModal.openRecurringPicker();
    await scheduleEditModal.addSpecificDays(popover);

    const daySelect = popover.getByRole('button', { name: '1', exact: true });
    await daySelect.click();
    await page
      .getByRole('menu')
      .getByRole('button', { name: '30', exact: true })
      .click();

    await popover
      .getByRole('button', { name: 'indefinitely', exact: true })
      .click();
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'for', exact: true })
      .click();
    await popover.locator('#end_occurrences').fill('4');

    const fromInput = popover.locator('#start');
    await fromInput.fill(format(start, 'M/d/yyyy'));
    await fromInput.press('Enter');

    await expect(
      popover.getByText(
        'Months without this day will use the last day of that month.',
      ),
    ).toBeVisible();

    await expect
      .poll(async () => {
        return (await popover.innerText()).match(/\d{1,2}\/\d{1,2}\/\d{4}/g);
      })
      .toEqual(expectedDates);

    await expect(popover).toMatchThemeScreenshots({
      mask: [popover.locator('#start')],
    });
  });

  test('shows a scheduled split transfer in its destination account', async () => {
    await page.evaluate(async () => {
      const $send = (
        window as unknown as {
          $send: <T>(type: string, args?: unknown) => Promise<T>;
        }
      ).$send;
      const query = <T>(
        table: string,
        filterExpressions: unknown[],
        selectExpressions: string[],
      ) =>
        $send<{ data: T[] }>('query', {
          table,
          tableOptions: {},
          filterExpressions,
          selectExpressions,
          groupExpressions: [],
          orderExpressions: [],
          calculation: false,
          rawMode: false,
          withDead: false,
          validateRefs: true,
          limit: null,
          offset: null,
        });

      const {
        data: [destinationAccount],
      } = await query<{ id: string }>(
        'accounts',
        [{ name: 'Ally Savings' }],
        ['id'],
      );
      const {
        data: [destinationPayee],
      } = await query<{ id: string }>(
        'payees',
        [{ transfer_acct: destinationAccount.id }],
        ['id'],
      );
      const {
        data: [schedule],
      } = await query<{ rule: string }>(
        'schedules',
        [{ name: 'Phone bills' }],
        ['rule'],
      );
      const rule = await $send<{
        actions: unknown[];
        conditions: unknown[];
        conditionsOp: 'and' | 'or';
        id: string;
        stage: 'pre' | 'post' | null;
      }>('rule-get', { id: schedule.rule });

      await $send('rule-update', {
        ...rule,
        actions: [
          ...rule.actions,
          {
            op: 'set-split-amount',
            value: -7_000,
            options: { splitIndex: 1, method: 'fixed-amount' },
          },
          {
            op: 'set-split-amount',
            value: null,
            options: { splitIndex: 2, method: 'remainder' },
          },
          {
            op: 'set',
            field: 'payee',
            value: destinationPayee.id,
            options: { splitIndex: 2 },
          },
        ],
      });
    });

    const destinationAccountPage =
      await navigation.goToAccountPage('Ally Savings');
    const previewTransfer = destinationAccountPage.transactionTableRow.filter({
      has: page.getByTestId('schedule-icon'),
      hasText: 'Bank of America',
    });

    await expect(previewTransfer).toHaveCount(1);
    await expect(previewTransfer.getByTestId('category')).toContainText('Due');
    await expect(previewTransfer.getByTestId('debit')).toHaveText('');
    await expect(previewTransfer.getByTestId('credit')).toHaveText('50.00');
  });

  test('creates two new schedules, posts both transactions and later completes one', async () => {
    // Adding two schedules with the same payee and account and amount, mimicking two different subscriptions
    let scheduleEditModal = await schedulesPage.addNewSchedule();
    await scheduleEditModal.fill({
      payee: 'Apple',
      account: 'HSBC',
      amount: 5,
    });
    await scheduleEditModal.add();

    scheduleEditModal = await schedulesPage.addNewSchedule();
    await scheduleEditModal.fill({
      payee: 'Apple',
      account: 'HSBC',
      amount: 5,
    });
    await scheduleEditModal.add();

    const schedule = schedulesPage.getNthSchedule(2);
    await expect(schedule.payee).toHaveText('Apple');
    await expect(schedule.account).toHaveText('HSBC');
    await expect(schedule.amount).toHaveText('~5.00');
    await expect(schedule.status).toHaveText('Due');
    await expect(page).toMatchThemeScreenshots();

    const schedule2 = schedulesPage.getNthSchedule(3);
    await expect(schedule2.payee).toHaveText('Apple');
    await expect(schedule2.account).toHaveText('HSBC');
    await expect(schedule2.amount).toHaveText('~5.00');
    await expect(schedule2.status).toHaveText('Due');
    await expect(page).toMatchThemeScreenshots();

    await schedulesPage.postNthSchedule(2);
    await expect(schedulesPage.getNthSchedule(2).status).toHaveText('Paid');
    await expect(schedulesPage.getNthSchedule(3).status).toHaveText('Due');
    await expect(page).toMatchThemeScreenshots();

    await schedulesPage.postNthSchedule(3);
    await expect(schedulesPage.getNthSchedule(2).status).toHaveText('Paid');
    await expect(schedulesPage.getNthSchedule(3).status).toHaveText('Paid');
    await expect(page).toMatchThemeScreenshots();

    // Go to transactions page
    const accountPage = await navigation.goToAccountPage('HSBC');
    const transaction = accountPage.getNthTransaction(0);
    await expect(transaction.payee).toHaveText('Apple');
    await expect(transaction.category).toHaveText('Categorize');
    await expect(transaction.debit).toHaveText('5.00');
    await expect(transaction.credit).toHaveText('');

    // Go to transactions page
    const transaction2 = accountPage.getNthTransaction(1);
    await expect(transaction2.payee).toHaveText('Apple');
    await expect(transaction2.category).toHaveText('Categorize');
    await expect(transaction2.debit).toHaveText('5.00');
    await expect(transaction2.credit).toHaveText('');

    const icon = transaction.payee.getByTestId('schedule-icon');
    await icon.hover();
    await expect(page).toMatchThemeScreenshots();

    const icon2 = transaction2.payee.getByTestId('schedule-icon');
    await icon2.hover();
    await expect(page).toMatchThemeScreenshots();
  });

  test('posts a later upcoming occurrence on its own date', async () => {
    await addWeeklyHomeDepotSchedule();

    // Upcoming rows come first, newest first: 01/08, then 01/01 (due)
    const accountPage = await navigation.goToAccountPage('HSBC');
    const homeDepot = accountPage.transactionTableRow.filter({
      hasText: 'Home Depot',
    });
    await expect(homeDepot).toHaveCount(2);

    await accountPage.selectNthTransaction(1);
    await accountPage.clickSelectAction(/^Post transaction$/);
    await expect(homeDepot.filter({ hasText: 'Due' })).toHaveCount(0);

    await accountPage.selectNthTransaction(0);
    await accountPage.clickSelectAction(/^Post transaction$/);

    await expect(homeDepot.filter({ hasText: 'Upcoming' })).toHaveCount(0);
    await expect(homeDepot.filter({ hasText: '01/08/2017' })).toHaveCount(1);
    await expect(homeDepot.filter({ hasText: '01/01/2017' })).toHaveCount(1);
  });

  test('posts selected occurrences in date order', async () => {
    await addWeeklyHomeDepotSchedule();

    const accountPage = await navigation.goToAccountPage('HSBC');
    const homeDepot = accountPage.transactionTableRow.filter({
      hasText: 'Home Depot',
    });
    await expect(homeDepot).toHaveCount(2);

    // Select the later date first
    await accountPage.selectNthTransaction(0);
    await accountPage.selectNthTransaction(1);
    await accountPage.clickSelectAction(/^Post transaction$/);

    await expect(homeDepot.filter({ hasText: 'Upcoming' })).toHaveCount(0);
    await expect(homeDepot.filter({ hasText: '01/08/2017' })).toHaveCount(1);
    await expect(homeDepot.filter({ hasText: '01/01/2017' })).toHaveCount(1);
  });

  test('creates a "full" list of schedules', async () => {
    // Schedules search shouldn't shrink with many schedules
    for (let i = 0; i < 10; i++) {
      const scheduleEditModal = await schedulesPage.addNewSchedule();
      await scheduleEditModal.fill({
        payee: 'Home Depot',
        account: 'HSBC',
        amount: 0,
      });
      await scheduleEditModal.add();
    }
    await expect(page).toMatchThemeScreenshots();
  });

  test('right clicking a schedule opens context menu', async () => {
    const scheduleEditModal = await schedulesPage.addNewSchedule();
    await scheduleEditModal.fill({
      payee: 'Home Depot',
      account: 'HSBC',
      amount: 25,
    });
    await scheduleEditModal.add();

    await schedulesPage.rightClickNthSchedule(2);
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Complete' })).toBeVisible();
  });
});
