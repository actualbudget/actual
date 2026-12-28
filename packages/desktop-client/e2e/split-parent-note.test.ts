import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import type { AccountPage } from './page-models/account-page';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

// Reproduction for #4381: a note that sits on the split *parent* is invisible
// to the account filter, so the "Filtered balance" omits the split entirely.
test.describe('split parent note filter', () => {
  let page: Page;
  let navigation: Navigation;
  let accountPage: AccountPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    navigation = new Navigation(page);
    const configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    await configurationPage.createTestFile();

    accountPage = await navigation.goToAccountPage('Ally Savings');
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('filtered balance counts a split whose note is only on the parent', async () => {
    await accountPage.createSplitTransaction([
      {
        payee: 'Krogger',
        notes: '#split-tag',
        debit: '333.33',
      },
      {
        category: 'General',
        debit: '222.22',
      },
      {
        debit: '111.11',
      },
    ]);

    // Sanity: the split exists and the note is on the parent row only
    await expect(accountPage.getNthTransaction(0).notes).toHaveText(
      '#split-tag',
    );
    await expect(accountPage.getNthTransaction(1).notes).toHaveText('');

    await accountPage.filterByNote('#split-tag');

    const filteredBalance = page.getByText('Filtered balance:');
    await expect(filteredBalance).toBeVisible();

    const balanceText = await filteredBalance.innerText();
    const tableText = await accountPage.transactionTable.innerText();
    console.log('[repro] filtered balance =', JSON.stringify(balanceText));
    console.log('[repro] table =', JSON.stringify(tableText));

    // Desired behaviour: the whole -$333.33 split counts, because its parent
    // carries the note. Today this shows $0.00 and an empty table.
    expect(balanceText).toContain('333.33');
  });
});
