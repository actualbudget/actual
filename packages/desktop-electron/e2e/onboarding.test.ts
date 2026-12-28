// oxlint-disable-next-line eslint/no-restricted-imports -- fix me
import { ConfigurationPage } from '@actual-app/web/e2e/page-models/configuration-page';
import { expect } from '@playwright/test';

import { test } from './fixtures';

test.describe('Onboarding', () => {
  let configurationPage: ConfigurationPage;

  test.beforeEach(async ({ electronPage }) => {
    configurationPage = new ConfigurationPage(electronPage);
  });

  test('checks the page visuals', async ({ electronPage }) => {
    // The first launch opens on the start page, with no server asked for
    await expect(electronPage.getByText('Welcome to Actual')).toBeVisible();
    await expect(electronPage).toHaveScreenshot();

    await configurationPage.clickOnSetUpServer();
    await expect(configurationPage.heading).toHaveText('Configure your server');
    // Already on this device only, there is no server to stop using
    await expect(
      electronPage.getByRole('button', { name: "Don't use a server" }),
    ).toHaveCount(0);
    await expect(electronPage).toHaveScreenshot();
  });

  test('starts the sync server and navigates to bootstrap page', async ({
    electronPage,
  }) => {
    await configurationPage.clickOnSetUpServer();
    const bootstrapPage = await configurationPage.clickOnStartSyncServer();

    await expect(bootstrapPage.getHeading()).toHaveText('Welcome to Actual!');
    await expect(electronPage).toHaveScreenshot();
  });
});
