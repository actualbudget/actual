import { expect, test } from './fixtures';

// The app's install name and home-screen shortcuts come from the web manifest,
// so the page must link exactly one, and it must be the full manifest. Only
// the production build shows a regression here: the dev server does not run
// the service worker plugin that used to add a second, placeholder manifest.
test.describe('Web manifest', () => {
  test('links only the full manifest', async ({ page }) => {
    await page.goto('/');

    const manifestLinks = page.locator('link[rel="manifest"]');
    await expect(manifestLinks).toHaveCount(1);
    await expect(manifestLinks).toHaveAttribute('href', '/site.webmanifest');
  });

  test('names the app and offers the Add Transaction shortcut', async ({
    page,
  }) => {
    const response = await page.request.get('/site.webmanifest');
    expect(response.ok()).toBe(true);

    const manifest = await response.json();
    expect(manifest.name).toBe('Actual');
    expect(manifest.shortcuts).toContainEqual(
      expect.objectContaining({
        name: 'Add Transaction',
        url: '/transactions/new',
      }),
    );
  });
});
