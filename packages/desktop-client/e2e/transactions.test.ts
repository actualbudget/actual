import type { Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import type { AccountPage } from './page-models/account-page';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

// Whether any part of the element is cut off by an ancestor inside the notes
// cell that clips its overflow.
function isClippedByNotesCell(locator: Locator) {
  return locator.evaluate(el => {
    const box = el.getBoundingClientRect();
    for (
      let parent = el.parentElement;
      parent && parent.getAttribute('data-testid') !== 'notes';
      parent = parent.parentElement
    ) {
      if (getComputedStyle(parent).overflow === 'visible') {
        continue;
      }
      const clip = parent.getBoundingClientRect();
      if (
        box.top < clip.top ||
        box.left < clip.left ||
        box.right > clip.right ||
        box.bottom > clip.bottom
      ) {
        return true;
      }
    }
    return false;
  });
}

test.describe('Transactions', () => {
  let page: Page;
  let navigation: Navigation;
  let accountPage: AccountPage;
  let configurationPage: ConfigurationPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    navigation = new Navigation(page);
    configurationPage = new ConfigurationPage(page);

    await page.goto('/');
    await configurationPage.createTestFile();

    accountPage = await navigation.goToAccountPage('Ally Savings');
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('checks the page visuals', async () => {
    await expect(page).toMatchThemeScreenshots();
  });

  test.describe('filters transactions', () => {
    // Reset filters
    test.afterEach(async () => {
      await accountPage.removeFilter(0);
    });

    test('by date', async () => {
      const filterTooltip = await accountPage.filterBy('Date');
      await expect(filterTooltip.locator).toMatchThemeScreenshots();

      // Open datepicker
      await page.keyboard.press('Space');
      const datepicker = page.getByTestId('date-select-tooltip');
      await expect(datepicker).toMatchThemeScreenshots();

      // Select "is xxxxx"
      await datepicker.getByText('20', { exact: true }).click();
      await filterTooltip.applyButton.click();

      // Assert that there are no transactions
      await expect(accountPage.transactionTable).toHaveText('No transactions');
      await expect(page).toMatchThemeScreenshots();
    });

    test('by date range', async () => {
      const filterTooltip = await accountPage.filterBy('Date');
      await filterTooltip.selectOp('is between');

      // A range far in the past matches nothing. Screenshot the editor only
      // once the bounds are filled in — a freshly picked `is between` seeds
      // both inputs with today's date, which would date-stamp the snapshot.
      await filterTooltip.fillRange('01/01/2000', '01/02/2000');
      await expect(filterTooltip.locator).toMatchThemeScreenshots();

      await filterTooltip.applyButton.click();

      // Both bounds are kept, and shown on the filter pill
      await expect(
        page.getByRole('button', {
          name: 'date is between 01/01/2000 and 01/02/2000',
        }),
      ).toBeVisible();
      await expect(accountPage.transactionTable).toHaveText('No transactions');
      await expect(page).toMatchThemeScreenshots();

      // Widening the range brings the transactions back
      await page.getByRole('button', { name: /^date is between/ }).click();
      const editTooltip = page.getByTestId('filters-menu-tooltip');
      await editTooltip.getByRole('textbox').nth(1).fill('12/31/2099');
      await editTooltip.getByRole('textbox').nth(1).blur();
      await editTooltip.getByRole('button', { name: 'Apply' }).click();

      await expect(accountPage.transactionTableRow.first()).toBeVisible();
    });

    test('by amount range', async () => {
      const filterTooltip = await accountPage.filterBy('Amount');
      await filterTooltip.selectOp('is between');

      // A range that no transaction can fall into
      await filterTooltip.fillRange('1000000.00', '1000001.00');
      await expect(filterTooltip.locator).toMatchThemeScreenshots();

      await filterTooltip.applyButton.click();

      // Both bounds are kept, and shown on the filter pill
      await expect(
        page.getByRole('button', {
          name: 'amount is between 1,000,000.00 and 1,000,001.00',
        }),
      ).toBeVisible();
      await expect(accountPage.transactionTable).toHaveText('No transactions');
      await expect(page).toMatchThemeScreenshots();
    });

    test('by category', async () => {
      const filterTooltip = await accountPage.filterBy('Category');
      await expect(filterTooltip.locator).toMatchThemeScreenshots();

      // Type in the autocomplete box
      const autocomplete = page.getByTestId('autocomplete');
      await expect(autocomplete).toMatchThemeScreenshots();

      // Ensure that autocomplete filters properly
      await page.keyboard.type('C');
      await expect(autocomplete).toMatchThemeScreenshots();

      // Select the active item
      await page.getByTestId('Clothing-category-item').click();
      await filterTooltip.applyButton.click();

      // Assert that there are only clothing transactions
      for (let i = 0; i < 5; i++) {
        await expect(accountPage.getNthTransaction(i).category).toHaveText(
          'Clothing',
        );
      }
      await expect(page).toMatchThemeScreenshots();
    });

    test('by category group', async () => {
      // Use Capital One Checking because it has transactions that aren't just Clothing
      accountPage = await navigation.goToAccountPage('Capital One Checking');

      const filterTooltip = await accountPage.filterBy('Category');

      await filterTooltip.locator
        .getByRole('button', { name: 'Category', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Category group', exact: true })
        .click();

      await expect(filterTooltip.locator).toMatchThemeScreenshots();

      // Type in the autocomplete box
      const autocomplete = page.getByTestId('autocomplete');
      await expect(autocomplete).toMatchThemeScreenshots();

      // Ensure that autocomplete filters properly
      await page.keyboard.type('U');
      await expect(autocomplete).toMatchThemeScreenshots();

      // Select the active item
      await page.getByTestId('Usual Expenses-category-group-item').click();
      await filterTooltip.applyButton.click();

      // Assert that there are only transactions with categories in the Usual Expenses group
      for (let i = 0; i < 5; i++) {
        await expect(accountPage.getNthTransaction(i).category).toHaveText(
          /^(Savings|Medical|Gift|General|Clothing|Entertainment|Restaurants|Food)$/,
        );
      }
      await expect(page).toMatchThemeScreenshots();
    });

    test('by payee', async () => {
      accountPage = await navigation.goToAccountPage('Capital One Checking');
      const filterTooltip = await accountPage.filterBy('Payee');
      const filtersMenuTooltip = page.getByTestId('filters-menu-tooltip');
      await expect(filterTooltip.locator).toMatchThemeScreenshots();

      // Type in the autocomplete box
      const autocomplete = filtersMenuTooltip.getByLabel('Payee');
      await expect(autocomplete).toMatchThemeScreenshots();

      // Open the textbox, auto-open is currently broken for anything that's not "is not"
      await autocomplete.click();

      await page.getByTestId('Kroger-payee-item').click();
      await filterTooltip.applyButton.click();

      // Assert that all Payees are Kroger
      for (let i = 0; i < 10; i++) {
        await expect(accountPage.getNthTransaction(i).payee).toHaveText(
          'Kroger',
        );
      }
      await accountPage.removeFilter(0);

      await accountPage.filterBy('Payee');
      await filtersMenuTooltip
        .getByRole('button', { name: 'contains' })
        .click();
      const textInput = filtersMenuTooltip.getByPlaceholder('nothing');

      await textInput.fill('De');
      await filterTooltip.applyButton.click();
      // Assert that all Payees are Deposit
      for (let i = 0; i < 9; i++) {
        await expect(accountPage.getNthTransaction(i).payee).toHaveText(
          'Deposit',
        );
      }

      await accountPage.removeFilter(0);

      await accountPage.filterBy('Payee');
      await filtersMenuTooltip
        .getByRole('button', { name: 'contains' })
        .click();

      await textInput.fill('l');
      await filterTooltip.applyButton.click();
      // Assert that both Payees contain the letter 'l'
      for (let i = 0; i < 2; i++) {
        await expect(accountPage.getNthTransaction(i).payee).toHaveText(/l/);
      }

      await accountPage.removeFilter(0);

      await accountPage.filterBy('Payee');
      await filtersMenuTooltip
        .getByRole('button', { name: 'does not contain' })
        .click();

      await textInput.fill('l');
      await filterTooltip.applyButton.click();
      // Assert that all Payees DO NOT contain the letter 'l'
      for (let i = 0; i < 19; i++) {
        await expect(accountPage.getNthTransaction(i).payee).not.toHaveText(
          /l/,
        );
      }

      await expect(page).toMatchThemeScreenshots();
    });
  });

  test('creates a test transaction', async () => {
    await accountPage.createSingleTransaction({
      payee: 'Home Depot',
      notes: 'Notes field',
      category: 'Food',
      debit: '12.34',
    });

    const transaction = accountPage.getNthTransaction(0);
    await expect(transaction.payee).toHaveText('Home Depot');
    await expect(transaction.notes).toHaveText('Notes field');
    await expect(transaction.category).toHaveText('Food');
    await expect(transaction.debit).toHaveText('12.34');
    await expect(transaction.credit).toHaveText('');
    await expect(page).toMatchThemeScreenshots();
  });

  test('tabs from a date picked with the mouse to the payee', async () => {
    await accountPage.addNewTransactionButton.click();

    await page
      .getByTestId('date-select-tooltip')
      .getByText('15', { exact: true })
      .click();
    await expect(
      accountPage.newTransactionRow.getByTestId('date').locator('input'),
    ).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(
      accountPage.newTransactionRow.getByTestId('payee').locator('input'),
    ).toBeFocused();
  });

  test('creates a split test transaction', async () => {
    await accountPage.createSplitTransaction([
      {
        payee: 'Krogger',
        notes: 'Notes',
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

    const firstTransaction = accountPage.getNthTransaction(0);
    await expect(firstTransaction.payee).toHaveText('Krogger');
    await expect(firstTransaction.notes).toHaveText('Notes');
    await expect(firstTransaction.category).toHaveText('Split');
    await expect(firstTransaction.debit).toHaveText('333.33');
    await expect(firstTransaction.credit).toHaveText('');

    const secondTransaction = accountPage.getNthTransaction(1);
    await expect(secondTransaction.payee).toHaveText('Krogger');
    await expect(secondTransaction.notes).toHaveText('');
    await expect(secondTransaction.category).toHaveText('General');
    await expect(secondTransaction.debit).toHaveText('222.22');
    await expect(secondTransaction.credit).toHaveText('');

    const thirdTransaction = accountPage.getNthTransaction(2);
    await expect(thirdTransaction.payee).toHaveText('Krogger');
    await expect(thirdTransaction.notes).toHaveText('');
    await expect(thirdTransaction.category).toHaveText('Categorize');
    await expect(thirdTransaction.debit).toHaveText('111.11');
    await expect(thirdTransaction.credit).toHaveText('');
    await expect(page).toMatchThemeScreenshots();
  });

  test('creates a transfer test transaction', async () => {
    await accountPage.enterSingleTransaction({
      payee: 'Bank of America',
      notes: 'Notes field',
      debit: '12.34',
    });

    let transaction = accountPage.getEnteredTransaction();
    await expect(transaction.category.locator('input')).toHaveValue('Transfer');
    await expect(page).toMatchThemeScreenshots();

    const balanceBeforeTransaction =
      await accountPage.accountBalance.textContent();
    const allAccountsBefore =
      await accountPage.sidebarAllAccountsBalance.textContent();
    const onBudgetBefore =
      await accountPage.sidebarOnBudgetBalance.textContent();

    await accountPage.addEnteredTransaction();

    transaction = accountPage.getNthTransaction(0);
    await expect(transaction.payee).toHaveText('Bank of America');
    await expect(transaction.notes).toHaveText('Notes field');
    await expect(transaction.category).toHaveText('Transfer');
    await expect(transaction.debit).toHaveText('12.34');
    await expect(transaction.credit).toHaveText('');

    // Wait for balance to update after adding transaction
    await expect(async () => {
      const balanceAfterTransaction =
        await accountPage.accountBalance.textContent();
      expect(balanceAfterTransaction).not.toBe(balanceBeforeTransaction);
    }).toPass();

    // For an on-budget transfer, net totals should be unchanged
    await expect(async () => {
      const allAccounts =
        await accountPage.sidebarAllAccountsBalance.textContent();
      const onBudget = await accountPage.sidebarOnBudgetBalance.textContent();
      expect(allAccounts).toBe(allAccountsBefore);
      expect(onBudget).toBe(onBudgetBefore);
    }).toPass();

    await expect(page).toMatchThemeScreenshots();
  });

  test.describe('links a manual transfer to an existing matching transaction', () => {
    const linkDialog = () => page.getByTestId('confirm-transfer-link-modal');

    // Adds a deposit to Bank of America, then a transfer to it from Ally
    // Savings, and returns the Bank of America rows with the deposit amount
    async function enterTransferWithMatch(
      answer: (dialog: Locator) => Promise<void>,
    ) {
      const bankPage = await navigation.goToAccountPage('Bank of America');
      await expect(bankPage.accountName).toHaveText('Bank of America');
      await bankPage.createSingleTransaction({ credit: '12.34' });

      accountPage = await navigation.goToAccountPage('Ally Savings');
      await expect(accountPage.accountName).toHaveText('Ally Savings');
      await accountPage.enterSingleTransaction({
        payee: 'Bank of America',
        debit: '12.34',
      });
      await accountPage.addTransactionButton.click();

      await expect(linkDialog()).toBeVisible();
      await answer(linkDialog());
      await expect(linkDialog()).toHaveCount(0);
      await accountPage.cancelTransactionButton.click();

      const transaction = accountPage.getNthTransaction(0);
      await expect(transaction.payee).toHaveText('Bank of America');
      await expect(transaction.debit).toHaveText('12.34');

      await navigation.goToAccountPage('Bank of America');
      await expect(bankPage.accountName).toHaveText('Bank of America');
      return bankPage.transactionTableRow.filter({
        has: page.getByTestId('credit').filter({ hasText: /^12\.34$/ }),
      });
    }

    test('cancels on Escape keeping the form intact, then links on Link', async () => {
      const rows = await enterTransferWithMatch(async dialog => {
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        // Form stays intact and can be submitted again
        await expect(
          page.getByTestId('new-transaction').getByTestId('debit'),
        ).toContainText('12.34');
        await accountPage.addTransactionButton.click();
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: 'Link' }).click();
      });
      await expect(rows).toHaveCount(1);
      await expect(rows.getByTestId('transfer-icon')).toBeVisible();
    });

    test('creates a new counterpart on Create new', async () => {
      const rows = await enterTransferWithMatch(dialog =>
        dialog.getByRole('button', { name: 'Create new' }).click(),
      );
      await expect(rows).toHaveCount(2);
    });
  });

  test.describe('notes tooltip', () => {
    test('shows the full note and its tags only when the note is truncated', async () => {
      const longNote =
        'This is a deliberately long note about a grocery run that should overflow the notes column and get truncated with an ellipsis #groceries at the very end of the note text.';

      await accountPage.createSingleTransaction({
        payee: 'Home Depot',
        notes: longNote,
      });
      await accountPage.createSingleTransaction({
        payee: 'Kroger',
        notes: 'short note',
      });

      const truncatedTransaction = accountPage.getNthTransaction(1);
      const shortTransaction = accountPage.getNthTransaction(0);
      await expect(truncatedTransaction.payee).toHaveText('Home Depot');
      await expect(shortTransaction.payee).toHaveText('Kroger');

      const truncatedNotes = truncatedTransaction.notes;
      const shortNotes = shortTransaction.notes;

      // A short note that fits in the column never shows a tooltip, even
      // after waiting past the tooltip's hover delay.
      await shortNotes.hover();
      await page.waitForTimeout(700);
      await expect(page.getByRole('tooltip')).not.toBeVisible();

      // A truncated note shows the full text, with tags rendered as pills,
      // in a tooltip.
      await truncatedNotes.hover();
      const tooltip = page.getByRole('tooltip');
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toContainText(longNote);
      await expect(
        tooltip.getByRole('button', { name: '#groceries' }),
      ).toBeVisible();
    });
  });

  test.describe('notes tags', () => {
    test('removes a single tag from the notes without shifting the layout', async () => {
      await accountPage.createSingleTransaction({
        payee: 'Kroger',
        notes: '#work coffee with #friends',
      });

      const transaction = accountPage.getNthTransaction(0);
      await expect(transaction.payee).toHaveText('Kroger');

      const notes = transaction.notes;
      const workTag = notes.getByRole('button', { name: '#work', exact: true });
      const friendsTag = notes.getByRole('button', {
        name: '#friends',
        exact: true,
      });
      const removeWorkTag = notes.getByRole('button', {
        name: 'Remove tag #work',
      });

      await expect(workTag).toBeVisible();
      await expect(removeWorkTag).toBeHidden();
      const workTagBox = await workTag.boundingBox();
      const friendsTagBox = await friendsTag.boundingBox();

      // Hovering reveals the remove button as an overlay: nothing moves.
      await workTag.hover();
      await expect(removeWorkTag).toBeVisible();
      expect(await workTag.boundingBox()).toEqual(workTagBox);
      expect(await friendsTag.boundingBox()).toEqual(friendsTagBox);

      // The remove button is fully visible rather than clipped by the cell,
      // for a tag at the very start of the notes and one at the very end.
      expect(await isClippedByNotesCell(removeWorkTag)).toBe(false);

      const removeFriendsTag = notes.getByRole('button', {
        name: 'Remove tag #friends',
      });
      await friendsTag.hover();
      await expect(removeFriendsTag).toBeVisible();
      expect(await isClippedByNotesCell(removeFriendsTag)).toBe(false);
      expect(await workTag.boundingBox()).toEqual(workTagBox);
      expect(await friendsTag.boundingBox()).toEqual(friendsTagBox);

      await workTag.hover();
      await removeWorkTag.click();

      // Only that tag is removed; the cell isn't opened for editing and the
      // table isn't filtered by the tag.
      await expect(notes).toHaveText('coffee with #friends');
      await expect(workTag).toHaveCount(0);
      await expect(friendsTag).toBeVisible();
      await expect(notes.getByRole('combobox')).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Delete filter' }),
      ).toHaveCount(0);
    });

    test('removes a tag from the truncated notes tooltip', async () => {
      const longNote =
        'This is a deliberately long note about a grocery run that should overflow the notes column and get truncated with an ellipsis #groceries at the very end of the note text.';

      await accountPage.createSingleTransaction({
        payee: 'Home Depot',
        notes: longNote,
      });

      const transaction = accountPage.getNthTransaction(0);
      await expect(transaction.payee).toHaveText('Home Depot');

      await transaction.notes.hover();
      const tooltip = page.getByRole('tooltip');
      await expect(tooltip).toBeVisible();

      const tag = tooltip.getByRole('button', {
        name: '#groceries',
        exact: true,
      });
      const tagBox = await tag.boundingBox();
      await tag.hover();
      const removeTag = tooltip.getByRole('button', {
        name: 'Remove tag #groceries',
      });
      await expect(removeTag).toBeVisible();
      expect(await tag.boundingBox()).toEqual(tagBox);
      await removeTag.click();

      await expect(transaction.notes).toHaveText(
        longNote.replace(' #groceries', ''),
      );
    });
  });

  test.describe('column manager', () => {
    test('hides and reorders columns', async () => {
      const header = page.getByTestId('transaction-table-header');
      await expect(header).toContainText('Notes');

      const modal = await accountPage.openTransactionColumnsModal();
      await expect(modal).toBeVisible();
      await expect(modal).toMatchThemeScreenshots();

      // Hide the notes column
      await modal.locator('label[for="toggle-column-notes"]').click();

      // Reorder the category column with the keyboard-accessible drag handle.
      // Two steps up moves it above the (hidden) notes row and then above
      // payee, so the saved order visibly changes in the table header.
      const dragHandle = modal.getByRole('button', {
        name: 'Reorder Category column',
      });
      await dragHandle.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');

      await modal.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(modal).not.toBeVisible();

      // The saved layout has notes hidden and category moved before payee
      await expect(header).toHaveText('DateCategoryPayeePaymentDeposit✓');
      await expect(page).toMatchThemeScreenshots();

      // Reopen: the saved configuration should be reflected in the modal
      await accountPage.openTransactionColumnsModal();
      await expect(modal.locator('#toggle-column-notes')).not.toBeChecked();

      // Reset to default restores the original layout
      await modal
        .getByRole('button', { name: 'Reset to default', exact: true })
        .click();
      await modal.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(modal).not.toBeVisible();

      await expect(header).toHaveText('DatePayeeNotesCategoryPaymentDeposit✓');
    });

    test('applies columns to all transaction tables when enabled', async () => {
      const header = page.getByTestId('transaction-table-header');

      // Hide the notes column for every transaction table
      const modal = await accountPage.openTransactionColumnsModal();
      await modal.locator('label[for="toggle-column-notes"]').click();
      await modal.getByText('Apply to all transaction tables').click();
      await modal.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(modal).not.toBeVisible();
      await expect(header).not.toContainText('Notes');

      // Another account follows the shared layout
      accountPage = await navigation.goToAccountPage('Bank of America');
      await expect(header).not.toContainText('Notes');
    });
  });
});
