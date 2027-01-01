import { join } from 'path';

import type { Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import type { AccountPage } from './page-models/account-page';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

test.describe('Accounts', () => {
  let page: Page;
  let navigation: Navigation;
  let configurationPage: ConfigurationPage;
  let accountPage: AccountPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    navigation = new Navigation(page);
    configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    await configurationPage.createTestFile();
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test(
    'creates a new account and views the initial balance transaction',
    { tag: '@vrt' },
    async () => {
      accountPage = await navigation.createAccount({
        name: 'New Account',
        offBudget: false,
        balance: 100,
      });

      const transaction = accountPage.getNthTransaction(0);
      await expect(transaction.payee).toHaveText('Starting Balance');
      await expect(transaction.notes).toHaveText('');
      await expect(transaction.category).toHaveText('Starting Balances');
      await expect(transaction.debit).toHaveText('');
      await expect(transaction.credit).toHaveText('100.00');
      await expect(page).toMatchThemeScreenshots();
    },
  );

  test(
    'account register widens amount columns for large balances',
    { tag: '@vrt' },
    async () => {
      accountPage = await navigation.createAccount({
        name: 'Large Balance Account',
        offBudget: false,
        balance: 12345678.9,
      });

      const transaction = accountPage.getNthTransaction(0);
      await expect(transaction.credit).toHaveText('12,345,678.90');

      const creditBox = await transaction.credit.boundingBox();
      expect(creditBox?.width).toBeGreaterThan(100); // default width is 100px

      await expect(page).toMatchThemeScreenshots();
    },
  );

  test('closes an account', { tag: '@vrt' }, async () => {
    accountPage = await navigation.goToAccountPage('Roth IRA');

    await expect(accountPage.accountName).toHaveText('Roth IRA');

    const modal = await accountPage.clickCloseAccount();
    await modal.selectTransferAccount('Vanguard 401k');
    await expect(page).toMatchThemeScreenshots();
    await modal.closeAccount();

    await expect(accountPage.accountName).toHaveText('Closed: Roth IRA');
    await expect(page).toMatchThemeScreenshots();
  });

  test('right clicking an account in sidebar opens context menu', async () => {
    await navigation.rightClickAccount('Roth IRA');
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Rename' })).toBeVisible();
  });

  test('right clicking a transaction row opens context menu', async () => {
    accountPage = await navigation.createAccount({
      name: 'New Account',
      offBudget: false,
      balance: 100,
    });

    await accountPage.rightClickNthTransaction(0);
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Delete' })).toBeVisible();
  });

  test('updates the running balance after editing a transaction amount', async () => {
    accountPage = await navigation.createAccount({
      name: 'Running balance',
      offBudget: false,
      balance: 0,
    });
    await accountPage.waitFor();
    await accountPage.createSingleTransaction({
      payee: '',
      notes: 'editable transaction',
      credit: '10.00',
    });

    await accountPage.setTransactionColumnVisibility('balance', true);

    const transaction = accountPage.getNthTransaction(0);
    await expect(transaction.balance).toHaveText('10.00');

    await transaction.credit.click();
    const creditInput = transaction.credit.getByRole('textbox');
    await creditInput.selectText();
    await creditInput.pressSequentially('25.00');
    await page.keyboard.press('Tab');

    await expect(transaction.balance).toHaveText('25.00');
  });

  for (const { method, entries, expected } of [
    {
      method: 'Enter on a balanced split',
      entries: ['35.00', '65.00'],
      expected: ['100.00', '35.00', '65.00'],
    },
    {
      method: 'Enter with a remainder',
      entries: ['35.00', '40.00', '25.00'],
      expected: ['100.00', '35.00', '40.00', '25.00'],
    },
    {
      method: 'Distribute across empty splits',
      entries: [],
      expected: ['100.00', '50.00', '50.00'],
    },
    {
      method: 'Distribute into an empty split',
      entries: ['35.00'],
      expected: ['100.00', '35.00', '65.00'],
    },
    {
      method: 'Distribute across filled splits',
      entries: ['10.00', '30.00'],
      expected: ['100.00', '25.00', '75.00'],
    },
  ]) {
    test(`saves an existing transaction split using ${method}`, async () => {
      accountPage = await navigation.createAccount({
        name: 'Split purchases',
        offBudget: false,
        balance: 0,
      });
      await accountPage.createSingleTransaction({ debit: '100.00' });

      const { category } = accountPage.getNthTransaction(0);
      await category.click();
      await page.getByTestId('split-transaction-button').click();

      const amounts = accountPage.transactionTableRow.getByTestId('debit');
      for (const [index, amount] of entries.entries()) {
        const cell = amounts.nth(index + 1);
        await cell.click();
        const input = cell.getByRole('textbox');
        await input.fill(amount);
        await input.press(method.startsWith('Distribute') ? 'Tab' : 'Enter');
      }
      if (method.startsWith('Distribute')) {
        await page.getByTestId('distribute-split-button').click();
      }
      await expect
        .poll(() =>
          amounts.evaluateAll(cells =>
            cells.map(cell => cell.getAttribute('title')),
          ),
        )
        .toEqual(expected);

      await waitForTransactionSaves(page);
      await page.reload();
      await expect(amounts).toHaveText(expected);
    });
  }

  for (const action of ['Add Split', 'Distribute']) {
    test(`preserves newer split edits after a delayed save reply with ${action}`, async () => {
      accountPage = await navigation.createAccount({
        name: 'Split purchases',
        offBudget: false,
        balance: 0,
      });
      await accountPage.createSingleTransaction({ debit: '100.00' });

      const delayedSave = await delayNextTransactionSaveReply(page);
      await accountPage.getNthTransaction(0).category.click();
      await page.getByTestId('split-transaction-button').click();
      const updates = await delayedSave.evaluate(gate => gate.updates);
      expect(updates).toEqual([expect.objectContaining({ transfer_id: null })]);

      const amounts = accountPage.transactionTableRow.getByTestId('debit');
      if (action === 'Add Split') {
        const firstSplitAmount = amounts.nth(1);
        await firstSplitAmount.click();
        const input = firstSplitAmount.getByRole('textbox');
        await input.fill('35.00');
        await input.press('Enter');
        await expect(amounts).toHaveCount(3);
      }
      await page.getByRole('button', { name: action, exact: true }).click();

      const expectedCount = action === 'Add Split' ? 4 : 3;
      const expectedAmount = action === 'Add Split' ? '35.00' : '50.00';
      await expect(amounts).toHaveCount(expectedCount);
      await expect(amounts.nth(1)).toHaveAttribute('title', expectedAmount);

      await waitForTransactionSaves(page);
      await delayedSave.evaluate(gate => gate.release());

      expect(await amounts.count()).toBe(expectedCount);
      expect(await amounts.nth(1).getAttribute('title')).toBe(expectedAmount);
      if (action === 'Distribute') {
        expect(await amounts.nth(2).getAttribute('title')).toBe('50.00');
      }
    });
  }

  test('shows the running balance when sorted by date oldest first', async () => {
    accountPage = await navigation.createAccount({
      name: 'Running balance',
      offBudget: false,
      balance: 100,
    });
    await accountPage.waitFor();
    await accountPage.createSingleTransaction({ debit: '30.00' });
    await accountPage.createSingleTransaction({ credit: '5.00' });
    await accountPage.setTransactionColumnVisibility('balance', true);

    // The first click sorts newest first, the second oldest first.
    const dateHeader = page.getByRole('button', { name: 'Date', exact: true });
    await dateHeader.click();
    await expect(accountPage.getNthTransaction(0).credit).toHaveText('5.00');
    await dateHeader.click();

    await expect(accountPage.getNthTransaction(0).payee).toHaveText(
      'Starting Balance',
    );
    await expect(accountPage.getNthTransaction(0).balance).toHaveText('100.00');
    await expect(accountPage.getNthTransaction(1).balance).toHaveText('70.00');
    await expect(accountPage.getNthTransaction(2).balance).toHaveText('75.00');
  });

  test(
    'bulk editing the date shows a properly formatted date picker',
    { tag: '@vrt' },
    async () => {
      async function measure(locator: Locator) {
        const box = await locator.boundingBox();
        if (!box) {
          throw new Error('Could not measure the date picker modal');
        }
        return box;
      }

      accountPage = await navigation.goToAccountPage('Ally Savings');
      await accountPage.waitFor();

      await accountPage.selectNthTransaction(0);
      await accountPage.clickSelectAction('Date');

      const dialog = page.getByRole('dialog');
      const calendarGrid = dialog.locator('.react-aria-CalendarGrid');
      await expect(calendarGrid).toBeVisible();

      // The calendar is horizontally centered in the modal, not pinned to a side
      const dialogBox = await measure(dialog);
      const calendarGridBox = await measure(calendarGrid);
      const leftGap = calendarGridBox.x - dialogBox.x;
      const rightGap =
        dialogBox.x +
        dialogBox.width -
        (calendarGridBox.x + calendarGridBox.width);
      expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(2);

      // The calendar is fully visible even for months spanning six rows
      // (April 2017 relative to the pinned e2e date of January 2017)
      await dialog.getByRole('button', { name: 'Next month' }).click();
      await dialog.getByRole('button', { name: 'Next month' }).click();
      await dialog.getByRole('button', { name: 'Next month' }).click();
      await expect(dialog.locator('.calendar-header-title')).toHaveText(
        'April 2017',
      );

      const sixRowDialogBox = await measure(dialog);
      const sixRowGridBox = await measure(calendarGrid);
      expect(sixRowGridBox.y + sixRowGridBox.height).toBeLessThanOrEqual(
        sixRowDialogBox.y + sixRowDialogBox.height,
      );

      await expect(dialog).toMatchThemeScreenshots();

      // On a wide screen the modal keeps a bounded width instead of
      // stretching to fit the 100%-wide calendar grid
      await page.setViewportSize({ width: 2560, height: 1080 });
      const wideDialogBox = await measure(dialog);
      expect(wideDialogBox.width).toBeLessThanOrEqual(700);
    },
  );

  test('shift-click range selection skips hidden reconciled transactions', async () => {
    accountPage = await navigation.createAccount({
      name: 'Range Select',
      offBudget: false,
      balance: 0,
    });
    await accountPage.waitFor();

    // Newest transactions are shown first, so the rows read
    // 'range-three' through 'range-one' from top to bottom.
    for (const note of ['one', 'two', 'three']) {
      await accountPage.createSingleTransaction({
        payee: '',
        notes: `range-${note}`,
        debit: '10.00',
      });
      await expect(
        accountPage.transactionTableRow.filter({ hasText: `range-${note}` }),
      ).toBeVisible();
    }

    // Mark the middle transaction as cleared and lock it via
    // reconciliation so it becomes reconciled.
    await accountPage.transactionTableRow
      .filter({ hasText: 'range-two' })
      .getByTestId('cleared')
      .click();

    await page.getByRole('button', { name: 'Reconcile', exact: true }).click();
    // The reconciliation amount is pre-filled with the cleared balance,
    // so submitting right away results in a zero difference.
    const reconcilePopover = page.locator('[data-popover]');
    await reconcilePopover.getByRole('textbox').waitFor();
    await reconcilePopover.getByRole('button', { name: 'Reconcile' }).click();
    await page.getByRole('button', { name: 'Lock transactions' }).click();

    // Showing the running balance keeps reconciled transactions loaded
    // even when they are hidden; they must still be excluded from
    // range selection.
    await accountPage.setTransactionColumnVisibility('balance', true);
    await accountPage.accountMenuButton.click();
    await page
      .getByRole('button', { name: 'Hide reconciled transactions' })
      .click();

    await expect(
      accountPage.transactionTableRow.filter({ hasText: 'range-two' }),
    ).not.toBeVisible();

    // Shift-click from the first to the last visible transaction.
    await accountPage.transactionTableRow
      .filter({ hasText: 'range-three' })
      .getByTestId('select')
      .click();
    await accountPage.transactionTableRow
      .filter({ hasText: 'range-one' })
      .getByTestId('select')
      .click({ modifiers: ['Shift'] });

    // Only the two visible transactions should be selected — not the
    // hidden reconciled one in between.
    await expect(accountPage.selectButton).toHaveText('2 transactions');
  });

  test('keeps the search applied after toggling reconciled transactions', async () => {
    accountPage = await navigation.createAccount({
      name: 'Search Toggle',
      offBudget: false,
      balance: 0,
    });
    await accountPage.waitFor();

    for (const note of ['search-match', 'search-other']) {
      await accountPage.createSingleTransaction({
        payee: '',
        notes: note,
        debit: '10.00',
      });
    }

    await page.getByPlaceholder('Search').fill('search-match');
    await expect(
      accountPage.transactionTableRow.filter({ hasText: 'search-other' }),
    ).not.toBeVisible();

    await accountPage.accountMenuButton.click();
    await page
      .getByRole('button', { name: /(Hide|Show) reconciled transactions/ })
      .click();

    await expect(
      accountPage.transactionTableRow.filter({ hasText: 'search-match' }),
    ).toBeVisible();
    await expect(
      accountPage.transactionTableRow.filter({ hasText: 'search-other' }),
    ).not.toBeVisible();
  });

  test('keeps the filter applied after toggling reconciled transactions', async () => {
    accountPage = await navigation.createAccount({
      name: 'Filter Toggle',
      offBudget: false,
      balance: 0,
    });
    await accountPage.waitFor();

    for (const note of ['filter-match', 'filter-other']) {
      await accountPage.createSingleTransaction({
        payee: '',
        notes: note,
        debit: '10.00',
      });
    }

    await accountPage.filterByNote('filter-match');
    await expect(
      accountPage.transactionTableRow.filter({ hasText: 'filter-other' }),
    ).not.toBeVisible();

    await accountPage.accountMenuButton.click();
    await page
      .getByRole('button', { name: /(Hide|Show) reconciled transactions/ })
      .click();

    await expect(
      accountPage.transactionTableRow.filter({ hasText: 'filter-match' }),
    ).toBeVisible();
    await expect(
      accountPage.transactionTableRow.filter({ hasText: 'filter-other' }),
    ).not.toBeVisible();
  });

  test('keeps unreconciled transactions after sorting with hidden reconciled ones', async () => {
    accountPage = await navigation.createAccount({
      name: 'Sort Hidden Reconciled',
      offBudget: false,
      balance: 0,
    });
    await accountPage.waitFor();

    async function importRows(rows: string[]) {
      const fileChooserPromise = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Import', exact: true }).click();
      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles({
        name: 'transactions.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          ['Date,Payee,Notes,Category,Amount', ...rows].join('\n'),
        ),
      });
      const importButton = page.getByRole('button', {
        name: /Import \d+ transactions?/,
      });
      await importButton.click();
      await expect(importButton).not.toBeVisible();
    }

    // More reconciled transactions than a single page of results (150),
    // all older than the unreconciled one, so sorting by oldest first
    // fills the first page with hidden transactions only.
    await importRows(
      Array.from(
        { length: 160 },
        (_, i) =>
          `2024-01-${String((i % 28) + 1).padStart(2, '0')},Old ${i},,,-1.00`,
      ),
    );

    await page.getByRole('button', { name: 'Reconcile', exact: true }).click();
    const reconcilePopover = page.locator('[data-popover]');
    await reconcilePopover.getByRole('textbox').waitFor();
    await reconcilePopover.getByRole('button', { name: 'Reconcile' }).click();
    await page.getByRole('button', { name: 'Lock transactions' }).click();

    await importRows(['2024-06-01,Recent,not-reconciled,,-10.00']);

    await accountPage.setTransactionColumnVisibility('balance', true);
    await accountPage.accountMenuButton.click();
    await page
      .getByRole('button', { name: 'Hide reconciled transactions' })
      .click();

    const unreconciled = accountPage.transactionTableRow.filter({
      hasText: 'not-reconciled',
    });
    await expect(unreconciled).toBeVisible();

    // Each click toggles the order: newest first, oldest first, then
    // newest first again.
    const dateHeader = page.getByRole('button', { name: 'Date', exact: true });
    await dateHeader.click();
    await dateHeader.click();

    await expect(unreconciled).toBeVisible();

    await dateHeader.click();

    // The running balance still counts the hidden reconciled transactions.
    await expect(unreconciled.getByTestId('balance')).toHaveText('-170.00');
  });

  test('opens the other side of a transfer from its arrow', async () => {
    accountPage = await navigation.goToAccountPage('Bank of America');
    await accountPage.createSingleTransaction({
      payee: 'Ally Savings',
      notes: 'Transfer to point out',
      debit: '12.34',
    });

    await accountPage.transactionTableRow
      .filter({ hasText: 'Transfer to point out' })
      .getByTestId('transfer-icon')
      .click();

    await expect(accountPage.accountName).toHaveText('Ally Savings');
    const otherSide = accountPage.transactionTableRow.filter({
      hasText: 'Transfer to point out',
    });
    await expect(otherSide).toHaveAttribute('data-pulse', 'true');
    await expect(otherSide).toBeInViewport();
    // The row is pointed out for a while only
    await expect(otherSide).not.toHaveAttribute('data-pulse');
  });

  test('opens the other side of a transfer older than the first loaded page', async () => {
    await page.evaluate(async () => {
      const $send = (
        window as unknown as {
          $send: <T>(type: string, args?: unknown) => Promise<T>;
        }
      ).$send;
      const accounts =
        await $send<{ id: string; name: string }[]>('accounts-get');
      const payees =
        await $send<{ id: string; transfer_acct: string | null }[]>(
          'payees-get',
        );
      const bankOfAmerica = accounts.find(a => a.name === 'Bank of America');
      const allySavings = accounts.find(a => a.name === 'Ally Savings');
      const allySavingsPayee = payees.find(
        p => p.transfer_acct === allySavings?.id,
      );
      if (!bankOfAmerica || !allySavings || !allySavingsPayee) {
        throw new Error('Missing test accounts');
      }

      // More newer transactions in Ally Savings than an account loads at
      // first, so the other side of the transfer is only on a later page
      await $send('transactions-batch-update', {
        added: Array.from({ length: 200 }, () => ({
          id: crypto.randomUUID(),
          account: allySavings.id,
          date: '2001-01-01',
          amount: -100,
        })),
      });
      await $send('transaction-add', {
        id: crypto.randomUUID(),
        account: bankOfAmerica.id,
        date: '2000-01-01',
        amount: -1234,
        payee: allySavingsPayee.id,
        notes: 'Old transfer to point out',
      });
    });

    accountPage = await navigation.goToAccountPage('Bank of America');
    await page.getByPlaceholder('Search').fill('Old transfer to point out');
    await accountPage.transactionTableRow
      .filter({ hasText: 'Old transfer to point out' })
      .getByTestId('transfer-icon')
      .click();

    await expect(accountPage.accountName).toHaveText('Ally Savings');
    const otherSide = accountPage.transactionTableRow.filter({
      hasText: 'Old transfer to point out',
    });
    await expect(otherSide).toHaveAttribute('data-pulse', 'true');
    await expect(otherSide).toBeInViewport();
  });

  test.describe('On Budget Accounts', () => {
    // Reset filters
    test.afterEach(async () => {
      await accountPage.removeFilter(0);
    });

    test('creates a transfer from two existing transactions', async () => {
      accountPage = await navigation.goToAccountPage('On budget');
      await accountPage.waitFor();

      await expect(accountPage.accountName).toHaveText('On Budget Accounts');

      await accountPage.filterByNote('Test Acc Transfer');

      await accountPage.createSingleTransaction({
        account: 'Ally Savings',
        payee: '',
        notes: 'Test Acc Transfer',
        category: 'Food',
        debit: '34.56',
      });

      await accountPage.createSingleTransaction({
        account: 'HSBC',
        payee: '',
        notes: 'Test Acc Transfer',
        category: 'Food',
        credit: '34.56',
      });

      // Wait for both newly created transactions to actually be in the
      // transaction list before selecting them. A bare waitForTimeout(100)
      // here is not enough under parallel CI load: the second
      // createSingleTransaction's row may still be mounting when the
      // selection clicks land, so the selection doesn't stick and the
      // 'Make transfer' button (rendered only when items are selected)
      // never appears.
      await expect(accountPage.getNthTransaction(1).payee).toBeVisible();

      await accountPage.selectNthTransaction(0);
      await accountPage.selectNthTransaction(1);
      await accountPage.clickSelectAction('Make transfer');

      let transaction = accountPage.getNthTransaction(0);
      await expect(transaction.payee).toHaveText('Ally Savings');
      await expect(transaction.category).toHaveText('Transfer');
      await expect(transaction.credit).toHaveText('34.56');
      await expect(transaction.account).toHaveText('HSBC');

      transaction = accountPage.getNthTransaction(1);
      await expect(transaction.payee).toHaveText('HSBC');
      await expect(transaction.category).toHaveText('Transfer');
      await expect(transaction.debit).toHaveText('34.56');
      await expect(transaction.account).toHaveText('Ally Savings');
    });
  });

  test.describe('Import Transactions', () => {
    test.beforeEach(async () => {
      accountPage = await navigation.createAccount({
        name: 'CSV import',
        offBudget: false,
        balance: 0,
      });
      await accountPage.waitFor();
    });

    async function importCsv(screenshot = false) {
      const fileChooserPromise = page.waitForEvent('filechooser');
      await accountPage.page
        .getByRole('button', { name: 'Import', exact: true })
        .click();

      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles(join(__dirname, 'data/test.csv'));

      const importButton = accountPage.page.getByRole('button', {
        name: /Import \d+ transactions/,
      });

      await importButton.waitFor({ state: 'visible' });

      if (screenshot) await expect(page).toMatchThemeScreenshots();

      await importButton.click();

      await expect(importButton).not.toBeVisible();
    }

    test('imports transactions from a CSV file', { tag: '@vrt' }, async () => {
      await importCsv(true);
    });

    test('preserves QIF categories in preview and imported transactions', async () => {
      const fileChooserPromise = page.waitForEvent('filechooser');
      await accountPage.page
        .getByRole('button', { name: 'Import', exact: true })
        .click();

      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles(join(__dirname, 'data/qif-categories.qif'));

      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText('Food', { exact: true })).toBeVisible();
      await expect(dialog.getByText('Income', { exact: true })).toBeVisible();

      await dialog
        .getByRole('button', { name: 'Import 2 transactions' })
        .click();

      const expense = accountPage.transactionTableRow.filter({
        hasText: 'QIF Cafe',
      });
      const income = accountPage.transactionTableRow.filter({
        hasText: 'QIF Salary',
      });
      await expect(expense.getByTestId('category')).toHaveText('Food');
      await expect(income.getByTestId('category')).toHaveText('Income');
    });

    test('import csv file twice', { tag: '@vrt' }, async () => {
      await importCsv(false);

      const fileChooserPromise = page.waitForEvent('filechooser');
      await accountPage.page
        .getByRole('button', { name: 'Import', exact: true })
        .click();

      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles(join(__dirname, 'data/test.csv'));

      const importButton = accountPage.page.getByRole('button', {
        name: /Import \d+ transactions/,
      });

      await importButton.waitFor({ state: 'visible' });

      await expect(page).toMatchThemeScreenshots();

      await expect(importButton).toBeDisabled();
      expect(await importButton.innerText()).toMatch(/Import 0 transactions/);

      await accountPage.page.getByRole('button', { name: 'Close' }).click();

      await expect(importButton).not.toBeVisible();
    });

    test('imports a new transaction when an unchecked match has the same amount', async () => {
      async function openCsv(content: string) {
        const fileChooserPromise = page.waitForEvent('filechooser');
        await accountPage.page
          .getByRole('button', { name: 'Import', exact: true })
          .click();
        const fileChooser = await fileChooserPromise;
        await fileChooser.setFiles({
          name: 'same-amount.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(content),
        });
        return page.getByRole('dialog');
      }

      let dialog = await openCsv(
        'Date,Payee,Notes,Amount\n2024-08-02,Netflix,,-8.99\n',
      );
      await dialog
        .getByRole('button', { name: 'Import 1 transactions' })
        .click();
      await expect(dialog).not.toBeVisible();

      // Netflix matches the existing transaction; Corner Coffee is new.
      dialog = await openCsv(
        'Date,Payee,Notes,Amount\n' +
          '2024-08-02,Netflix,Subscription,-8.99\n' +
          '2024-07-31,Corner Coffee,Latte,-8.99\n',
      );
      await expect(dialog.getByText('Corner Coffee')).toBeVisible();

      // Uncheck the Netflix row: merge -> import as new -> skip
      const netflixCheckbox = dialog
        .getByTestId('row')
        .filter({ hasText: 'Netflix' })
        .getByRole('checkbox');
      await netflixCheckbox.click();
      await netflixCheckbox.click();
      await dialog
        .getByRole('button', { name: 'Import 1 transactions' })
        .click();
      await expect(dialog).not.toBeVisible();

      await expect(
        accountPage.transactionTableRow.filter({ hasText: 'Corner Coffee' }),
      ).toBeVisible();
      await expect(
        accountPage.transactionTableRow.filter({ hasText: 'Subscription' }),
      ).toHaveCount(0);
    });

    test('import notes checkbox is not shown for CSV files', async () => {
      const fileChooserPromise = page.waitForEvent('filechooser');
      await accountPage.page
        .getByRole('button', { name: 'Import', exact: true })
        .click();

      const fileChooser = await fileChooserPromise;
      await fileChooser.setFiles(join(__dirname, 'data/test.csv'));

      // Verify the import notes checkbox is not visible for CSV files
      const importNotesCheckbox = page.getByRole('checkbox', {
        name: 'Import notes from file',
      });
      await expect(importNotesCheckbox).not.toBeVisible();

      // Import the transactions
      const importButton = page.getByRole('button', {
        name: /Import \d+ transactions/,
      });
      await importButton.click();

      // Verify the transactions were imported
      await expect(importButton).not.toBeVisible();
    });
  });
});

async function waitForTransactionSaves(page: Page) {
  // Rows update optimistically. A no-op write waits behind the queued saves.
  await page.evaluate(() =>
    window.$send('transactions-batch-update', { updated: [] }),
  );
}

async function delayNextTransactionSaveReply(page: Page) {
  return page.evaluateHandle(async () => {
    const worker = await window.Actual.getServerSocket();
    if (!worker) {
      throw new Error('The transaction register has no backend worker');
    }

    const { promise: replyReceived, resolve: holdReply } =
      Promise.withResolvers<MessageEvent>();
    const postMessage = worker.postMessage.bind(worker);
    const onMessage = worker.onmessage?.bind(worker);

    worker.postMessage = (...args: Parameters<Worker['postMessage']>) => {
      const [request] = args;
      if (request.name === 'transactions-batch-update') {
        worker.postMessage = postMessage;
        worker.onmessage = (event: MessageEvent) => {
          if (event.data.type === 'reply' && event.data.id === request.id) {
            holdReply(event);
          } else {
            onMessage?.(event);
          }
        };
      }
      postMessage(...args);
    };

    return {
      updates: replyReceived.then(event => event.data.result.updated),
      async release() {
        const event = await replyReceived;
        worker.onmessage = onMessage ?? null;
        onMessage?.(event);
        // Let the register's transition render before checking its rows.
        await new Promise<void>(resolve =>
          requestAnimationFrame(() => requestIdleCallback(() => resolve())),
        );
      },
    };
  });
}
