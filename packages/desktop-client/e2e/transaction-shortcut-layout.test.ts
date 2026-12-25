import { expect, test } from './fixtures';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

test('new transaction shortcut follows the typed letter on non-QWERTY layouts', async ({
  browser,
}) => {
  const page = await browser.newPage();
  try {
    await page.goto('/');
    await new ConfigurationPage(page).createTestFile();
    const account = await new Navigation(page).createAccount({
      name: 'Shortcut layout test',
      offBudget: false,
      balance: 100,
    });
    const keyboard = await page.context().newCDPSession(page);
    const press = async (key: string, code: string) => {
      await keyboard.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key,
        code,
      });
      await keyboard.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key,
        code,
      });
    };

    await expect(account.newTransactionRow).toBeHidden();
    // On US Dvorak, the QWERTY K position produces the letter T.
    await press('t', 'KeyK');
    if (process.env.ACTUAL_SHORTCUT_PROOF) {
      await page.screenshot({ path: process.env.ACTUAL_SHORTCUT_PROOF });
    }
    await expect(account.newTransactionRow).toBeVisible();

    await account.cancelTransactionButton.click();
    // On the same layout, the physical QWERTY T position produces Y, not T.
    await press('y', 'KeyT');
    await expect(account.newTransactionRow).toBeHidden();

    await page.keyboard.press('t');
    await expect(account.newTransactionRow).toBeVisible();
  } finally {
    await page.close();
  }
});
