import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { MobileAccountPage } from './mobile-account-page';

export class MobileTransactionEntryPage {
  readonly page: Page;
  readonly header: Locator;
  readonly amountField: Locator;
  readonly transactionForm: Locator;
  readonly footer: Locator;
  readonly addTransactionButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.header = page.getByRole('heading');
    this.transactionForm = page.getByTestId('transaction-form');
    this.amountField = this.transactionForm.getByTestId('amount-input');
    this.footer = page.getByTestId('transaction-form-footer');
    this.addTransactionButton = this.footer.getByRole('button', {
      name: 'Add transaction',
    });
  }

  async waitFor(...options: Parameters<Locator['waitFor']>) {
    await this.transactionForm.waitFor(...options);
  }

  async fillAmount(value: string) {
    // Tapping first keeps the caret move on focus from undoing fill's selection
    await this.amountField.click();
    await this.amountField.fill(value);
    await this.amountField.blur();
    await expect(this.amountField).toHaveValue(value);
  }

  async fillField(fieldLocator: Locator, content: string) {
    await fieldLocator.click();
    const comboboxInput = this.page.getByRole('combobox').locator('input');
    // pressSequentially + option click: fill()+Enter breaks the autocomplete
    // highlight and selects "None"/wrong entry under CPU contention.
    await comboboxInput.pressSequentially(content);
    await this.page
      .getByRole('option')
      .filter({ hasText: content })
      .first()
      .click();
    await comboboxInput.waitFor({ state: 'hidden' });
    await fieldLocator.filter({ hasText: content }).waitFor();
  }

  async createTransaction() {
    await this.addTransactionButton.click();

    return new MobileAccountPage(this.page);
  }
}
