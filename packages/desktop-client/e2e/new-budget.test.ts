import type { Page, Request } from '@playwright/test';

import { expect, test } from './fixtures';
import { BudgetPage } from './page-models/budget-page';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

const serverUrl = 'https://sync.example.test';

type ServerRequests = {
  uploads: Request[];
  createdKeys: Request[];
  accessGrants: unknown[];
};

// A sync server that takes whatever it is sent, and keeps what the new
// budget page is meant to send it
async function mockSyncServer(
  page: Page,
  {
    isMultiuser,
    isFirstEncryptedUploadFailing = false,
  }: { isMultiuser: boolean; isFirstEncryptedUploadFailing?: boolean },
): Promise<ServerRequests> {
  const requests: ServerRequests = {
    uploads: [],
    createdKeys: [],
    accessGrants: [],
  };
  let hasFailedEncryptedUpload = false;
  const loginMethod = isMultiuser ? 'openid' : 'password';

  await page.context().route(`${serverUrl}/**`, async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data: unknown = {};

    switch (path) {
      case '/sync/sync':
        await route.fulfill({
          status: 503,
          json: { status: 'error', reason: 'network-failure' },
        });
        return;
      case '/account/needs-bootstrap':
        data = {
          bootstrapped: true,
          multiuser: isMultiuser,
          availableLoginMethods: [
            { method: loginMethod, active: true, displayName: loginMethod },
          ],
        };
        break;
      case '/account/login-methods':
        await route.fulfill({
          json: { methods: [{ method: loginMethod, active: true }] },
        });
        return;
      case '/account/validate':
        data = {
          validated: true,
          userName: 'owner',
          displayName: 'Owner',
          userId: 'user-owner',
          permission: 'ADMIN',
          loginMethod,
        };
        break;
      case '/sync/list-user-files':
      case '/api-keys':
        // Lists, the second asked for by the settings once the budget is
        // on the server
        data = [];
        break;
      case '/admin/users/':
        // Answered as a bare list, not in the usual envelope
        await route.fulfill({
          json: [
            {
              id: 'user-owner',
              userName: 'owner',
              displayName: 'Owner',
              enabled: true,
              owner: true,
              role: 'ADMIN',
            },
            {
              id: 'user-alex',
              userName: 'alex',
              displayName: 'Alex',
              enabled: true,
              owner: false,
              role: 'BASIC',
            },
            {
              id: 'user-sam',
              userName: 'sam',
              displayName: 'Sam',
              enabled: false,
              owner: false,
              role: 'BASIC',
            },
          ],
        });
        return;
      case '/sync/upload-user-file':
        requests.uploads.push(request);
        if (
          isFirstEncryptedUploadFailing &&
          !hasFailedEncryptedUpload &&
          request.headers()['x-actual-encrypt-meta']
        ) {
          hasFailedEncryptedUpload = true;
          await route.abort();
          return;
        }
        await route.fulfill({ json: { status: 'ok', groupId: 'group-id' } });
        return;
      case '/sync/user-create-key':
        requests.createdKeys.push(request);
        break;
      case '/sync/user-get-key': {
        // The key the budget was last given, as the server keeps it
        const createdKey = requests.createdKeys.at(-1)?.postDataJSON();
        if (createdKey) {
          data = {
            id: createdKey.keyId,
            salt: createdKey.keySalt,
            test: createdKey.testContent,
          };
        }
        break;
      }
      case '/admin/access/':
        requests.accessGrants.push(request.postDataJSON());
        break;
      default:
    }

    await route.fulfill({ json: { status: 'ok', data } });
  });

  return requests;
}

async function openNewBudgetSetup(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start budgeting' }).waitFor();
  await page.evaluate(async url => {
    await window.$send('set-server-url', { url, validate: false });
    await window.$send('subscribe-set-token', { token: 'test-session' });
  }, serverUrl);
  await page.reload();

  await new ConfigurationPage(page).openNewBudgetSetup();
}

test.describe('New budget on a sync server', () => {
  let page: Page;

  test.beforeEach(async ({ browser }) => {
    // Tall enough for the whole page with its last section open
    page = await browser.newPage({ viewport: { width: 1280, height: 1300 } });
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('syncs the budget to the server unless told otherwise', async () => {
    const requests = await mockSyncServer(page, { isMultiuser: false });
    await openNewBudgetSetup(page);

    const section = page.getByRole('button', { name: /Sync and security/ });
    await expect(section).toContainText('Syncs to your server');
    // Sharing is for servers with more than one user
    await section.click();
    await expect(page.getByText('Who can open this budget')).toHaveCount(0);

    await new ConfigurationPage(page).createBudget();
    expect(requests.uploads).toHaveLength(1);
    expect(requests.createdKeys).toHaveLength(0);
  });

  test('keeps the budget on the device until it is asked to sync', async () => {
    const requests = await mockSyncServer(page, { isMultiuser: false });
    await openNewBudgetSetup(page);

    const section = page.getByRole('button', { name: /Sync and security/ });
    await section.click();
    await page.getByLabel('Sync to the server').uncheck();
    await expect(section).toContainText('Kept on this device only');
    // Nothing reaches the server to be encrypted
    await expect(page.getByLabel('End-to-end encryption')).toHaveCount(0);

    await new ConfigurationPage(page).createBudget();
    await expect(page.getByText('Sync disabled')).toBeVisible();
    expect(requests.uploads).toHaveLength(0);

    // Opened again, it is still left off the server, and is not nagged
    // about being there
    await page.reload();
    await new BudgetPage(page).waitFor();
    await expect(page.getByText('Sync disabled')).toBeVisible();
    await expect(page.getByText('This file is not a cloud file')).toHaveCount(
      0,
    );
    expect(requests.uploads).toHaveLength(0);

    const settingsPage = await new Navigation(page).goToSettingsPage();
    await settingsPage.goToSection('General');
    const startSyncing = settingsPage.settings.getByRole('button', {
      name: 'Start syncing',
    });
    await startSyncing.click();
    await expect(startSyncing).toHaveCount(0);
    expect(requests.uploads).toHaveLength(1);
  });

  test(
    'encrypts the budget with the password it is given',
    { tag: '@vrt' },
    async () => {
      const requests = await mockSyncServer(page, { isMultiuser: false });
      await openNewBudgetSetup(page);

      const section = page.getByRole('button', { name: /Sync and security/ });
      await section.click();
      await page.getByLabel('End-to-end encryption').check();
      // Folded away again, as by someone who takes the page to be done
      await section.click();
      const password = page.getByLabel('Encryption password');
      await expect(password).toHaveCount(0);

      // No budget is made while the password is missing, and the field that
      // wants it is brought back into view
      await page.getByRole('button', { name: 'Create budget' }).click();
      const passwordError = page.getByText(
        'Enter a password to encrypt the budget with.',
      );
      await expect(passwordError).toBeVisible();
      await expect(password).toHaveAttribute(
        'aria-describedby',
        /new-budget-encryption-error/,
      );
      expect(requests.uploads).toHaveLength(0);

      // Typing it clears the error and leaves the field where it is
      await password.fill('a password for it');
      await expect(passwordError).toHaveCount(0);
      await expect(password).toBeVisible();
      await expect(password).toHaveValue('a password for it');
      await expect(section).toContainText('Encrypted');
      // Off the page's controls, so that none is pictured as hovered
      await page.mouse.move(0, 0);
      // The form alone: the page around it is not what is being checked
      await expect(page.locator('form')).toMatchThemeScreenshots();

      await new ConfigurationPage(page).createBudget();
      expect(requests.createdKeys).toHaveLength(1);
      // Once to put the budget on the server, once more encrypted
      expect(requests.uploads).toHaveLength(2);
      expect(requests.uploads[0].headers()['x-actual-encrypt-meta']).toBe(
        undefined,
      );
      const { keyId } = requests.createdKeys[0].postDataJSON();
      expect(
        JSON.parse(requests.uploads[1].headers()['x-actual-encrypt-meta'])
          .keyId,
      ).toBe(keyId);
    },
  );

  test('offers the upload again when the encrypted budget does not arrive', async () => {
    const requests = await mockSyncServer(page, {
      isMultiuser: false,
      isFirstEncryptedUploadFailing: true,
    });
    await openNewBudgetSetup(page);

    await page.getByRole('button', { name: /Sync and security/ }).click();
    await page.getByLabel('End-to-end encryption').check();
    await page.getByLabel('Encryption password').fill('a password for it');

    await new ConfigurationPage(page).createBudget();
    // The key is on the server, and the budget that it encrypts is not
    expect(requests.createdKeys).toHaveLength(1);
    expect(requests.uploads).toHaveLength(2);
    await expect(
      page.getByText('The encrypted budget was not uploaded'),
    ).toBeVisible();
    await expect(
      page.getByText('The budget was created without encryption'),
    ).toHaveCount(0);

    // Uploaded again with the key that was saved, not with a new one
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect.poll(() => requests.uploads.length).toBe(3);
    const { keyId } = requests.createdKeys[0].postDataJSON();
    expect(
      JSON.parse(requests.uploads[2].headers()['x-actual-encrypt-meta']).keyId,
    ).toBe(keyId);
    expect(requests.createdKeys).toHaveLength(1);
  });

  test(
    'shares the budget with the users that are picked',
    { tag: '@vrt' },
    async () => {
      const requests = await mockSyncServer(page, { isMultiuser: true });
      await openNewBudgetSetup(page);

      const section = page.getByRole('button', { name: /Sync and security/ });
      await section.click();
      const users = page.getByRole('group', {
        name: 'Who can open this budget',
      });
      // Not the owner, who has access anyway, nor a user who is disabled
      await expect(users.getByRole('checkbox')).toHaveCount(1);
      await users.getByLabel('Alex (alex)').check();
      await expect(section).toContainText('Shared');
      // The form alone: the page around it is not what is being checked
      await expect(page.locator('form')).toMatchThemeScreenshots();

      await new ConfigurationPage(page).createBudget();
      expect(requests.uploads).toHaveLength(1);
      expect(requests.accessGrants).toEqual([
        {
          fileId: requests.uploads[0].headers()['x-actual-file-id'],
          userId: 'user-alex',
        },
      ]);
    },
  );
});
