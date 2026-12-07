import type { Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import type { AccountPage } from './page-models/account-page';
import { ConfigurationPage } from './page-models/configuration-page';
import { Navigation } from './page-models/navigation';

async function expectSeparatedModalActions(
  cancelButton: Locator,
  continueButton: Locator,
) {
  const [cancelBox, continueBox] = await Promise.all([
    cancelButton.boundingBox(),
    continueButton.boundingBox(),
  ]);
  if (!cancelBox || !continueBox) {
    throw new Error('expected visible auto-categorize modal actions');
  }

  const horizontallySeparated =
    cancelBox.x + cancelBox.width + 7 <= continueBox.x ||
    continueBox.x + continueBox.width + 7 <= cancelBox.x;
  const verticallySeparated =
    cancelBox.y + cancelBox.height + 7 <= continueBox.y ||
    continueBox.y + continueBox.height + 7 <= cancelBox.y;
  expect(horizontallySeparated || verticallySeparated).toBe(true);
}

async function expectModelPickerLayout(page: Page) {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('expected a model-picker viewport');

  const search = page.getByRole('combobox', { name: 'Model' });
  const refresh = page.getByRole('button', { name: 'Refresh models' });
  const listbox = page.getByRole('listbox', {
    name: 'Available OpenAI models',
  });
  const layoutItems = listbox.locator('h3, [role="option"]');
  const [searchBox, refreshBox, listboxBox] = await Promise.all([
    search.boundingBox(),
    refresh.boundingBox(),
    listbox.boundingBox(),
  ]);
  if (!searchBox || !refreshBox || !listboxBox) {
    throw new Error('expected a visible model picker');
  }

  expect(boxesDoNotOverlap(searchBox, refreshBox)).toBe(true);
  for (const box of [searchBox, refreshBox, listboxBox]) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  }

  const layoutItemBoxes = await Promise.all(
    Array.from({ length: await layoutItems.count() }, (_, index) =>
      layoutItems.nth(index).boundingBox(),
    ),
  );
  if (layoutItemBoxes.some(box => box === null)) {
    throw new Error('expected visible model headings and options');
  }
  const visibleLayoutItemBoxes = layoutItemBoxes as NonNullable<
    Awaited<ReturnType<Locator['boundingBox']>>
  >[];
  for (let index = 1; index < visibleLayoutItemBoxes.length; index++) {
    expect(
      boxesDoNotOverlap(
        visibleLayoutItemBoxes[index - 1],
        visibleLayoutItemBoxes[index],
      ),
    ).toBe(true);
  }

  const longIncompatibleOption = listbox.getByRole('option', {
    name: /gpt-incompatible-model-with-a-very-long-provider-generated-identifier/i,
  });
  const reason = longIncompatibleOption.getByText(
    'This model cannot accept the text categorization request shape required by this feature and should remain readable on multiple lines.',
  );
  const [optionBox, optionButtonBox, reasonBox] = await Promise.all([
    longIncompatibleOption.boundingBox(),
    longIncompatibleOption.getByRole('button').boundingBox(),
    reason.boundingBox(),
  ]);
  if (!optionBox || !optionButtonBox || !reasonBox) {
    throw new Error('expected a readable long model compatibility warning');
  }
  expect(optionButtonBox.x).toBeCloseTo(optionBox.x, 0);
  expect(optionButtonBox.width).toBeCloseTo(optionBox.width, 0);
  expect(reasonBox.y).toBeGreaterThanOrEqual(optionBox.y);
  expect(reasonBox.y + reasonBox.height).toBeLessThanOrEqual(
    optionBox.y + optionBox.height + 1,
  );

  const listDimensions = await listbox.evaluate(element => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(listDimensions.scrollHeight).toBeGreaterThan(
    listDimensions.clientHeight,
  );
  await longIncompatibleOption.scrollIntoViewIfNeeded();
  await expect(longIncompatibleOption).toBeVisible();
}

const longCompatibleModelId =
  'gpt-compatible-model-with-a-very-long-provider-generated-identifier';

const syntheticReceiptPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL9zQAAAABJRU5ErkJggg==',
  'base64',
);

async function openManualReceiptReview(page: Page, fileName: string) {
  await page.goto('/receipts');
  await expect(page.getByTestId('native-receipts-page')).toBeVisible();
  await page.getByLabel('Upload receipt images').setInputFiles({
    buffer: syntheticReceiptPng,
    mimeType: 'image/png',
    name: fileName,
  });
  const cancelProcessing = page.getByRole('button', {
    name: 'Cancel current receipt',
  });
  const enterManually = page.getByRole('button', {
    name: 'Enter receipt text manually',
  });
  const merchant = page.getByLabel('Merchant');
  await expect(cancelProcessing.or(enterManually).or(merchant)).toBeVisible();
  if (await cancelProcessing.isVisible()) {
    await cancelProcessing
      .click({ force: true, timeout: 1_000 })
      .catch(() => undefined);
  }
  if (!(await merchant.isVisible())) {
    await expect(enterManually.or(merchant)).toBeVisible();
    if (await enterManually.isVisible()) {
      await enterManually.click();
    }
  }
  await expect(merchant).toBeVisible();
  await merchant.fill('Manual layout market');
  await page.getByLabel('Total').fill('4.50');
  await page.getByLabel('OCR transcript').fill('Synthetic receipt transcript');
}

async function expectReceiptReviewLayout(page: Page, viewportWidth: number) {
  const [dropzoneBox, queueRowBox, previewBox, metadataBox] = await Promise.all(
    [
      page.getByTestId('receipt-upload-dropzone').boundingBox(),
      page.getByTestId('receipt-queue-row').boundingBox(),
      page.getByTestId('receipt-preview-card').boundingBox(),
      page.getByTestId('receipt-metadata-fields').boundingBox(),
    ],
  );
  if (!dropzoneBox || !queueRowBox || !previewBox || !metadataBox) {
    throw new Error(
      'expected all receipt review sections to have layout boxes',
    );
  }
  expect(dropzoneBox.y + dropzoneBox.height).toBeLessThanOrEqual(
    queueRowBox.y + 1,
  );
  expect(queueRowBox.y + queueRowBox.height).toBeLessThanOrEqual(
    previewBox.y + 1,
  );
  expect(previewBox.y + previewBox.height).toBeLessThanOrEqual(
    metadataBox.y + 1,
  );
  expect(queueRowBox.height).toBeGreaterThanOrEqual(44);
  expect(queueRowBox.x + queueRowBox.width).toBeLessThanOrEqual(
    viewportWidth + 1,
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(viewportWidth + 1);

  await expect(page.getByLabel('Total')).toBeVisible();
  await expect(page.getByLabel('Time')).toHaveCount(0);
  await expect(page.getByLabel('Subtotal')).toHaveCount(0);
  await expect(page.getByLabel('Tax')).toHaveCount(0);
  await expect(page.getByLabel('Tip')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add line item' })).toHaveCount(
    0,
  );

  const transcript = page.getByLabel('OCR transcript');
  await transcript.scrollIntoViewIfNeeded();
  await expect(transcript).toBeVisible();
  const scrollContainerDimensions = await transcript.evaluate(element => {
    let ancestor = element.parentElement;
    while (ancestor) {
      const overflowY = getComputedStyle(ancestor).overflowY;
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        ancestor.scrollHeight > ancestor.clientHeight
      ) {
        return {
          clientHeight: ancestor.clientHeight,
          scrollHeight: ancestor.scrollHeight,
          scrollTop: ancestor.scrollTop,
        };
      }
      ancestor = ancestor.parentElement;
    }
    const scrollingElement = document.scrollingElement;
    return scrollingElement
      ? {
          clientHeight: scrollingElement.clientHeight,
          scrollHeight: scrollingElement.scrollHeight,
          scrollTop: scrollingElement.scrollTop,
        }
      : null;
  });
  expect(scrollContainerDimensions).not.toBeNull();
  expect(scrollContainerDimensions?.scrollHeight).toBeGreaterThan(
    scrollContainerDimensions?.clientHeight ?? 0,
  );
  expect(scrollContainerDimensions?.scrollTop).toBeGreaterThan(0);

  const saveReceipt = page.getByRole('button', { name: 'Save receipt' });
  const [transcriptBox, saveReceiptBox] = await Promise.all([
    transcript.boundingBox(),
    saveReceipt.boundingBox(),
  ]);
  if (!transcriptBox || !saveReceiptBox) {
    throw new Error(
      'expected transcript and save receipt action to have layout boxes',
    );
  }
  expect(saveReceiptBox.y).toBeGreaterThanOrEqual(
    transcriptBox.y + transcriptBox.height,
  );
  await saveReceipt.scrollIntoViewIfNeeded();
  await expect(saveReceipt).toBeVisible();
}

async function configureOpenAiCategorizationSettings(
  page: Page,
  selectedCategoryCount: number,
) {
  await page.route('**/validate', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          displayName: 'E2E user',
          loginMethod: 'password',
          permission: 'ADMIN',
          prefs: {},
          userId: 'e2e-user',
          userName: 'e2e-user',
        },
        status: 'ok',
      }),
    });
  });
  await page.route('**/finance/status', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: { configured: true, source: 'budget' },
        status: 'ok',
      }),
    });
  });
  await page.route('**/finance/models*', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          models: [
            {
              compatibility: 'compatible',
              id: 'gpt-5.6-terra',
              isRecommended: true,
              reason: null,
            },
            {
              compatibility: 'compatible',
              id: longCompatibleModelId,
              isRecommended: false,
              reason: null,
            },
            {
              compatibility: 'incompatible',
              id: 'gpt-incompatible-model-with-a-very-long-provider-generated-identifier',
              isRecommended: false,
              reason:
                'This model cannot accept the text categorization request shape required by this feature and should remain readable on multiple lines.',
            },
          ],
        },
        status: 'ok',
      }),
    });
  });
  await page.evaluate(
    async ({ serverUrl, selectedCategories }) => {
      const categories = await window.$send('get-categories');
      const categoryIds = categories.list
        .slice(0, selectedCategories)
        .map(category => category.id);
      const settings = JSON.stringify({
        categoryGuidance: {},
        categoryIds,
        masterPrompt: 'Choose the most suitable category.',
        model:
          'gpt-compatible-model-with-a-very-long-provider-generated-identifier',
      });

      await window.$send('set-server-url', {
        url: serverUrl,
        validate: false,
      });
      await window.$send('subscribe-set-token', { token: 'e2e-token' });
      await window.$send('save-prefs', { cloudFileId: 'e2e-file-id' });
      await window.$send('preferences/save', {
        id: 'finance.openai-categorization',
        value: settings,
      });
      window.__actionsForMenu.mergeSyncedPrefs({
        'finance.openai-categorization': settings,
      });
    },
    {
      selectedCategories: selectedCategoryCount,
      serverUrl: new URL('/', page.url()).origin,
    },
  );
}

async function reloadAndOpenCategorizationSettings(page: Page) {
  await page.reload();
  await page.waitForFunction(() => typeof window.__navigate === 'function');
  await page.evaluate(() => window.__navigate?.('/settings'));
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(
    page.getByText('An OpenAI API key is configured for this budget.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Refresh models' }),
  ).toBeEnabled();
}

function boxesDoNotOverlap(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
) {
  return (
    first.x + first.width <= second.x ||
    second.x + second.width <= first.x ||
    first.y + first.height <= second.y ||
    second.y + second.height <= first.y
  );
}

async function configureCategorizationReviewFixture(
  page: Page,
  inspectRequest?: (request: unknown) => void,
) {
  await page.route('**/finance/categorize', async route => {
    const request = route.request().postDataJSON() as {
      candidates: Array<{ candidate_id: string }>;
      categories: Array<{ category_id: string }>;
    };
    inspectRequest?.(request);
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          proposals: request.candidates.map(candidate => ({
            candidate_id: candidate.candidate_id,
            category_id: request.categories[0].category_id,
            confidence: 'high',
            explanation:
              'A deliberately long deterministic explanation must remain separate from the current category and category control.',
          })),
          usage: null,
        },
        status: 'ok',
      }),
    });
  });

  await page.evaluate(async serverUrl => {
    const categories = await window.$send('get-categories');
    const categoryId = categories.list[0]?.id;
    if (!categoryId) throw new Error('expected a demo category');

    const settings = JSON.stringify({
      categoryGuidance: {},
      categoryIds: [categoryId],
      masterPrompt: 'Choose the most suitable category.',
      model: 'gpt-4.1-mini',
    });
    await window.$send('set-server-url', { url: serverUrl, validate: false });
    await window.$send('subscribe-set-token', { token: 'e2e-token' });
    await window.$send('save-prefs', { cloudFileId: 'e2e-file-id' });
    await window.$send('preferences/save', {
      id: 'finance.openai-categorization',
      value: settings,
    });
    window.__actionsForMenu.mergeSyncedPrefs({
      'finance.openai-categorization': settings,
    });
  }, new URL('/', page.url()).origin);
}

function categorizationPayee(index: number) {
  return `A deliberately long merchant description ${index} that must wrap without covering categorization controls`;
}

async function openCategorizationReview(
  page: Page,
  accountPage: AccountPage,
  proposalCount = 1,
) {
  await configureCategorizationReviewFixture(page);
  for (let index = 1; index <= proposalCount; index++) {
    await accountPage.createSingleTransaction({
      date: '01/01/2017',
      debit: '12.34',
      payee: categorizationPayee(index),
    });
  }
  await page.getByRole('button', { name: 'Auto-categorize' }).click();
  await page
    .getByRole('button', { name: 'Review eligible transactions' })
    .click();
  await page
    .getByRole('checkbox', {
      name: 'I understand and want to generate suggestions for this run',
    })
    .check();
  await page.getByRole('button', { name: 'Generate suggestions' }).click();
  await expect(
    page.getByText(`${proposalCount} suggestions selected.`),
  ).toBeVisible();
}

async function expectCategorizationReviewControlsDoNotOverlap(
  page: Page,
  expectedVisibleRows = 1,
) {
  const dialog = page.getByRole('dialog');
  const reviewRows = dialog.getByTestId('categorization-review-row');
  const reviewList = dialog.getByTestId('categorization-review-list');
  await expect(reviewRows).toHaveCount(expectedVisibleRows);
  const firstReviewRow = reviewRows.first();
  const payee = firstReviewRow.getByText(
    /^A deliberately long merchant description \d+ that must wrap without covering categorization controls$/,
  );
  const direction = firstReviewRow.getByText('Outflow');
  const amount = firstReviewRow.getByText(/12\.34/);
  const date = firstReviewRow.getByText('2017-01-01');
  const currentCategory = firstReviewRow.getByText('Current: Uncategorized');
  const categoryLabel = firstReviewRow.locator(
    'label[for^="categorization-category-"]',
  );
  const categoryControl = firstReviewRow.locator(
    '[id^="categorization-category-"]',
  );
  const explanation = firstReviewRow.getByText(
    'A deliberately long deterministic explanation must remain separate from the current category and category control.',
  );
  const confidence = firstReviewRow.getByText('high confidence');

  await expect(categoryLabel).toHaveCount(1);
  await expect(categoryControl).toHaveCount(1);
  await expect(categoryLabel).toHaveAttribute(
    'for',
    await categoryControl.getAttribute('id'),
  );

  const namedLocators = {
    payee,
    direction,
    amount,
    date,
    currentCategory,
    categoryLabel,
    categoryControl,
    confidence,
    explanation,
  };
  const dialogBox = await dialog.boundingBox();
  const boxes = Object.fromEntries(
    await Promise.all(
      Object.entries(namedLocators).map(async ([name, locator]) => [
        name,
        await locator.boundingBox(),
      ]),
    ),
  );
  if (!dialogBox || Object.values(boxes).some(box => box === null)) {
    throw new Error('expected visible categorization review controls');
  }

  const visibleBoxes = boxes as Record<
    keyof typeof namedLocators,
    NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>
  >;
  const reviewRowBoxes = await Promise.all(
    Array.from({ length: expectedVisibleRows }, (_, index) =>
      reviewRows.nth(index).boundingBox(),
    ),
  );
  if (reviewRowBoxes.some(box => box === null)) {
    throw new Error('expected visible categorization review rows');
  }
  const nonNullReviewRowBoxes = reviewRowBoxes as NonNullable<
    Awaited<ReturnType<Locator['boundingBox']>>
  >[];
  for (let index = 0; index < nonNullReviewRowBoxes.length; index++) {
    for (
      let nextIndex = index + 1;
      nextIndex < nonNullReviewRowBoxes.length;
      nextIndex++
    ) {
      expect(
        boxesDoNotOverlap(
          nonNullReviewRowBoxes[index],
          nonNullReviewRowBoxes[nextIndex],
        ),
      ).toBe(true);
    }
  }
  const nonOverlappingPairs: Array<
    readonly [keyof typeof namedLocators, keyof typeof namedLocators]
  > = [
    ['payee', 'direction'],
    ['payee', 'amount'],
    ['payee', 'date'],
    ['currentCategory', 'categoryLabel'],
    ['currentCategory', 'categoryControl'],
    ['currentCategory', 'confidence'],
    ['categoryLabel', 'categoryControl'],
    ['categoryControl', 'confidence'],
    ['currentCategory', 'explanation'],
    ['categoryControl', 'explanation'],
    ['confidence', 'explanation'],
  ];
  for (const [first, second] of nonOverlappingPairs) {
    expect(boxesDoNotOverlap(visibleBoxes[first], visibleBoxes[second])).toBe(
      true,
    );
  }
  for (const box of Object.values(visibleBoxes)) {
    expect(box.x).toBeGreaterThanOrEqual(dialogBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(
      dialogBox.x + dialogBox.width + 1,
    );
  }

  const listDimensions = await reviewList.evaluate(element => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  if (expectedVisibleRows > 1) {
    expect(listDimensions.scrollHeight).toBeGreaterThan(
      listDimensions.clientHeight,
    );
  }
  const applyButton = dialog.getByRole('button', {
    name: /Apply \d+ categories/,
  });
  await applyButton.scrollIntoViewIfNeeded();
  await expect(applyButton).toBeVisible();
}

async function openScoreMergeTestAccount(page: Page) {
  await page.goto('/');
  await new ConfigurationPage(page).startFresh();
  await page
    .getByTestId('table')
    .getByRole('button', { name: 'Add account' })
    .click();
  const newAccount = page.getByRole('dialog');
  await newAccount.getByLabel('Name').fill('Score merge test');
  await newAccount.getByLabel('Balance').fill('0');
  await newAccount.getByRole('button', { name: 'Create', exact: true }).click();
  return new Navigation(page).goToAccountPage('Score merge test');
}

test('merges eligible pairs in one click at the score cutoff and can undo the batch', async ({
  page,
}) => {
  const accountPage = await openScoreMergeTestAccount(page);
  let transactionCount = 0;
  for (const [payee, debit, copies] of [
    ['Score cafe', '23.45', 2],
    ['Score market', '34.56', 2],
    ['Ambiguous transit', '4.56', 3],
  ] as const) {
    for (let copy = 0; copy < copies; copy++) {
      await accountPage.createSingleTransaction({ payee, debit });
      await expect(accountPage.transactionTableRow).toHaveCount(
        ++transactionCount,
      );
    }
  }
  await expect(accountPage.accountBalance).toHaveText('-129.70');
  await page.getByRole('button', { name: 'Review duplicates' }).click();
  const dialog = page.getByRole('dialog');
  const threshold = dialog.getByRole('spinbutton', { name: 'Minimum score' });
  const directMerge = dialog.getByRole('button', { name: /^Merge by score/ });
  const cafe = dialog.getByRole('group').filter({ hasText: 'Score cafe' });
  const ambiguous = dialog
    .getByRole('group')
    .filter({ hasText: 'Ambiguous transit' });
  await expect(ambiguous).toHaveCount(3);

  await threshold.fill('96');
  await expect(directMerge).toHaveText('Merge by score (0)');
  await expect(directMerge).toBeDisabled();
  await threshold.fill('95');
  await expect(directMerge).toHaveText('Merge by score (2)');
  await expect(accountPage.accountBalance).toHaveText('-129.70');
  await cafe.getByRole('button', { name: 'Queue merge', exact: true }).click();
  await expect(directMerge).toBeDisabled();
  await cafe.getByRole('button', { name: 'Unqueue merge' }).click();

  await directMerge.click();
  await expect(
    dialog.getByText('Merged 2 duplicate pairs.', { exact: false }),
  ).toBeVisible();
  await expect(ambiguous).toHaveCount(3);
  await expect(accountPage.accountBalance).toHaveText('-71.69');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await accountPage.transactionTable.click();
  await page.keyboard.press('Control+z');
  await expect(accountPage.accountBalance).toHaveText('-129.70');

  await page.getByRole('button', { name: 'Review duplicates' }).click();
  await threshold.fill('95');
  await cafe.getByRole('button', { name: 'Queue merge', exact: true }).click();
  const keepBoth = ambiguous.getByRole('button', { name: 'Keep both' });
  await keepBoth.first().click();
  await expect(ambiguous).toHaveCount(2);
  await keepBoth.first().click();
  await expect(directMerge).toHaveText('Merge by score (3)');
  await expect(
    cafe.getByRole('button', { name: 'Unqueue merge' }),
  ).toBeVisible();
  await expect(directMerge).toBeDisabled();
  await expect(accountPage.accountBalance).toHaveText('-129.70');
});

test('keeps the queued merge action visible at the bottom of duplicate review', async ({
  page,
}) => {
  const accountPage = await openScoreMergeTestAccount(page);
  let transactionCount = 0;
  for (const [day, payee, debit] of [
    ['01', 'Footer cafe', '11.11'],
    ['02', 'Footer shop', '22.22'],
    ['03', 'Footer deli', '33.33'],
    ['04', 'Footer market', '44.44'],
  ] as const) {
    for (let copy = 0; copy < 2; copy++) {
      await accountPage.createSingleTransaction({
        date: `01/${day}/2016`,
        payee,
        debit,
      });
      await expect(accountPage.transactionTableRow).toHaveCount(
        ++transactionCount,
      );
    }
  }
  await expect(accountPage.accountBalance).toHaveText('-222.20');
  await page.setViewportSize({ width: 390, height: 590 });
  await page.getByRole('button', { name: 'Review duplicates' }).click();
  const dialog = page.getByRole('dialog', { name: 'Modal dialog' });
  const merge = dialog.getByRole('button', { name: /^Merge queued pairs/ });
  const lastPair = dialog
    .getByRole('group')
    .filter({ hasText: 'Footer market' });
  const queueLast = lastPair.getByRole('button', {
    name: 'Queue merge',
    exact: true,
  });
  await expect(merge).toBeDisabled();
  await expect(merge).toBeInViewport({ ratio: 1 });
  await expect(queueLast).not.toBeInViewport();
  const initial = await merge.boundingBox();

  await queueLast.scrollIntoViewIfNeeded();
  await expect(merge).toBeInViewport({ ratio: 1 });
  await queueLast.click();
  await expect(merge).toHaveText('Merge queued pairs (1)');
  const scrolled = await merge.boundingBox();
  if (!initial || !scrolled) throw new Error('Expected a visible merge footer');
  expect(Math.abs(scrolled.y - initial.y)).toBeLessThan(2);
  await merge.click();
  await expect(lastPair).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('main')).toContainText(/Balance\s*-177\.76/);
  await expect(page.getByRole('option', { name: /Footer market/ })).toHaveCount(
    1,
  );
});

test.describe('Minimum score help', () => {
  test.use({ hasTouch: true });

  test('explains why a pair above the cutoff can still be skipped', async ({
    page,
  }) => {
    const accountPage = await openScoreMergeTestAccount(page);
    for (const [index, day] of ['01', '03', '05'].entries()) {
      await accountPage.createSingleTransaction({
        date: `01/${day}/2016`,
        payee: 'Repeat cafe',
        debit: '16.71',
      });
      await expect(accountPage.transactionTableRow).toHaveCount(index + 1);
    }
    await page.getByRole('button', { name: 'Review duplicates' }).click();
    const review = page.getByRole('dialog', { name: 'Modal dialog' });
    await review.getByRole('spinbutton', { name: 'Minimum score' }).fill('84');
    await expect(review.getByText('Score: 85').first()).toBeVisible();
    await expect(
      review.getByRole('button', { name: 'Merge by score (0)' }),
    ).toBeDisabled();

    const helpButton = review.getByRole('button', {
      name: 'About minimum score',
    });
    const help = page.getByRole('dialog', { name: 'About minimum score' });
    await helpButton.tap();
    await expect(help).toContainText('84 or higher');
    await expect(help).toContainText('share a transaction');
    await expect(help).toContainText('different import IDs');
    await page.keyboard.press('Escape');
    await expect(help).not.toBeVisible();
    await expect(helpButton).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(help).toBeVisible();
  });
});

test.describe('Native finance workflows', () => {
  let page: Page;
  let navigation: Navigation;
  let accountPage: AccountPage;

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    navigation = new Navigation(page);

    await page.goto('/');
    await new ConfigurationPage(page).createTestFile();
    accountPage = await navigation.createAccount({
      name: 'Native finance review',
      balance: 0,
      offBudget: false,
    });
  });

  test.afterEach(async () => {
    await page?.close();
  });

  test('keeps categorization scope review local until OpenAI consent is possible', async () => {
    await page.getByRole('button', { name: 'Auto-categorize' }).click();

    await expect(
      page.getByRole('heading', { name: 'Auto-categorize transactions' }),
    ).toBeVisible();
    const categorizationScope = page.getByRole('button', {
      name: 'Transactions to classify',
    });
    await expect(categorizationScope).toBeVisible();
    await categorizationScope.click();
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Date range' })
      .click();
    await expect(categorizationScope).toContainText('Inclusive date range');
    await expect(page.getByLabel('Start date')).toBeVisible();
    await expect(page.getByLabel('End date')).toBeVisible();

    const cancelButton = page.getByRole('button', { name: 'Cancel' });
    const reviewButton = page.getByRole('button', {
      name: 'Review eligible transactions',
    });
    await expectSeparatedModalActions(cancelButton, reviewButton);
    await reviewButton.click();
    await expect(
      page.getByText(
        'Choose at least one category in OpenAI categorization settings.',
      ),
    ).toBeVisible();
    await expect(
      page.getByRole('checkbox', {
        name: 'I understand and want to generate suggestions for this run',
      }),
    ).not.toBeVisible();
  });

  test('keeps auto-categorize actions separated at narrow widths', async () => {
    await page.setViewportSize({ width: 350, height: 700 });
    await page.getByRole('button', { name: 'Auto-categorize' }).click();

    const autoCategorizeDialog = page.getByRole('dialog');
    const cancelButton = autoCategorizeDialog.getByRole('button', {
      name: 'Cancel',
    });
    const reviewButton = autoCategorizeDialog.getByRole('button', {
      name: 'Review eligible transactions',
    });
    await expectSeparatedModalActions(cancelButton, reviewButton);

    const [dialogBox, reviewBox] = await Promise.all([
      autoCategorizeDialog.boundingBox(),
      reviewButton.boundingBox(),
    ]);
    if (!dialogBox || !reviewBox) {
      throw new Error(
        'expected a visible auto-categorize modal at narrow width',
      );
    }
    expect(reviewBox.x + reviewBox.width).toBeLessThanOrEqual(
      dialogBox.x + dialogBox.width + 1,
    );
  });

  test('keeps manual receipt review sections readable and scrollable at desktop and narrow widths', async () => {
    for (const viewportWidth of [1234, 375]) {
      await page.setViewportSize({ width: viewportWidth, height: 700 });
      await openManualReceiptReview(page, `synthetic-${viewportWidth}.png`);
      await expectReceiptReviewLayout(page, viewportWidth);
    }
  });

  test('keeps long model-picker rows readable at narrow widths and browser zoom', async () => {
    await configureOpenAiCategorizationSettings(page, 1);

    await page.setViewportSize({ width: 350, height: 800 });
    await reloadAndOpenCategorizationSettings(page);
    const search = page.getByRole('combobox', {
      name: 'Model',
    });
    await search.scrollIntoViewIfNeeded();
    await expect(search).toHaveAttribute('aria-expanded', 'false');
    await expect(search).toHaveValue(longCompatibleModelId);
    const [searchBox, documentWidth] = await Promise.all([
      search.boundingBox(),
      page.evaluate(() => document.documentElement.scrollWidth),
    ]);
    if (!searchBox) {
      throw new Error('expected a visible closed model picker');
    }
    expect(searchBox.x).toBeGreaterThanOrEqual(0);
    expect(searchBox.x + searchBox.width).toBeLessThanOrEqual(351);
    expect(documentWidth).toBeLessThanOrEqual(351);

    await search.click();
    await expect(
      page.getByRole('option', {
        name: /gpt-incompatible-model-with-a-very-long-provider-generated-identifier/i,
      }),
    ).toBeVisible();

    await expectModelPickerLayout(page);
    await page.setViewportSize({ width: 320, height: 800 });
    await expectModelPickerLayout(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => {
      document.body.style.zoom = '1.25';
    });
    await expectModelPickerLayout(page);
  });

  test('autosaves categorization settings and restores them after reload', async () => {
    await configureOpenAiCategorizationSettings(page, 0);
    await reloadAndOpenCategorizationSettings(page);

    const modelSearch = page.getByRole('combobox', {
      name: 'Model',
    });
    await modelSearch.scrollIntoViewIfNeeded();
    await modelSearch.click();
    const selectedModel = page.getByRole('option', {
      name: /gpt-5\.6-terra/i,
    });
    await expect(selectedModel).toBeVisible();
    await selectedModel.getByRole('button').click();

    const instructions = page.getByRole('textbox', {
      name: 'Categorization instructions',
    });
    const savedInstructions =
      'Use the merchant name and transaction direction for this test.';
    await instructions.fill(savedInstructions);
    await page.getByRole('button', { name: 'Select all' }).click();

    await expect(page.getByRole('status')).toHaveText('Settings saved');

    const persistedSettings = await page.evaluate(async () => {
      const preferences = await window.$send('preferences/get');
      const serializedSettings = preferences['finance.openai-categorization'];
      if (typeof serializedSettings !== 'string') {
        throw new Error('expected persisted categorization settings');
      }
      return serializedSettings;
    });
    expect(persistedSettings).toContain('"model":"gpt-5.6-terra"');
    expect(persistedSettings).toContain(savedInstructions);
    expect(JSON.parse(persistedSettings).categoryIds.length).toBeGreaterThan(0);

    await reloadAndOpenCategorizationSettings(page);
    await expect(modelSearch).toHaveValue('gpt-5.6-terra');
    await expect(instructions).toHaveValue(savedInstructions);
    await expect(
      page.getByRole('button', { name: 'Select all' }),
    ).toBeDisabled();
  });

  test('keeps review controls separate and labeled at desktop and narrow widths', async () => {
    await openCategorizationReview(page, accountPage);
    await expectCategorizationReviewControlsDoNotOverlap(page);

    await page.setViewportSize({ width: 350, height: 700 });
    await expectCategorizationReviewControlsDoNotOverlap(page);
  });

  test('keeps eleven long proposal cards scrollable and non-overlapping', async () => {
    await openCategorizationReview(page, accountPage, 11);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Page 1 of 2')).toBeVisible();
    await expectCategorizationReviewControlsDoNotOverlap(page, 10);

    await page.setViewportSize({ width: 350, height: 700 });
    await expectCategorizationReviewControlsDoNotOverlap(page, 10);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => {
      document.body.style.zoom = '1.25';
    });
    await expectCategorizationReviewControlsDoNotOverlap(page, 10);

    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(dialog.getByText('Page 2 of 2')).toBeVisible();
    await expect(dialog.getByTestId('categorization-review-row')).toHaveCount(
      1,
    );
  });

  test('uses checked transactions from either auto-categorize entry point', async () => {
    await accountPage.createSingleTransaction({
      date: '01/01/2017',
      payee: 'Checked transaction',
      debit: '12.34',
    });

    const categorizationScope = page.getByRole('button', {
      name: 'Transactions to classify',
    });

    await page.getByRole('button', { name: 'Auto-categorize' }).click();
    await expect(categorizationScope).toContainText('Current filtered view');
    await page.keyboard.press('Escape');

    await accountPage.selectNthTransaction(0);
    await page.getByRole('button', { name: 'Auto-categorize' }).click();
    await expect(categorizationScope).toContainText('Selected transactions');
    await page.keyboard.press('Escape');

    await accountPage.clickSelectAction('Auto-categorize');
    await expect(categorizationScope).toContainText('Selected transactions');
  });

  test('reviews duplicate and recurring candidates without changing transactions or schedules', async () => {
    for (let copy = 0; copy < 2; copy++) {
      await accountPage.createSingleTransaction({
        date: '01/01/2016',
        payee: 'Keep both purchases',
        debit: '98.76',
      });
      await expect(accountPage.transactionTableRow).toHaveCount(copy + 1);
    }
    await page.getByRole('button', { name: 'Review duplicates' }).click();
    const duplicateDialog = page.getByRole('dialog');
    const reviewedPair = duplicateDialog
      .getByRole('group')
      .filter({ hasText: 'Keep both purchases' });
    await expect(reviewedPair).toContainText('Same transaction date');
    await expect(reviewedPair).toContainText('Same normalized merchant');
    const allAccountsBalance = await page
      .getByRole('link', { name: /^All accounts/ })
      .textContent();
    await reviewedPair.getByRole('button', { name: 'Keep both' }).click();
    await expect(reviewedPair).toHaveCount(0);
    expect(
      await page.getByRole('link', { name: /^All accounts/ }).textContent(),
    ).toBe(allAccountsBalance);

    await page.getByRole('button', { name: 'Close' }).click();
    const recurringImportChooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import' }).click();
    await (
      await recurringImportChooser
    ).setFiles({
      name: 'native-recurring-candidate.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        [
          'Date,Payee,Notes,Category,Amount',
          '2026-04-15,Native recurring charge,,Food,-12.34',
          '2026-05-15,Native recurring charge,,Food,-12.34',
          '2026-06-15,Native recurring charge,,Food,-12.34',
          '2026-07-15,Native recurring charge,,Food,-12.34',
        ].join('\n'),
      ),
    });
    const importRecurringTransactions = page.getByRole('button', {
      name: /Import 4 transactions/,
    });
    await expect(importRecurringTransactions).toBeVisible();
    await importRecurringTransactions.click();
    await expect(importRecurringTransactions).not.toBeVisible();

    const schedulesPage = await navigation.goToSchedulesPage();
    await schedulesPage.page
      .getByRole('button', { name: 'Review recurring payments' })
      .click();
    const recurringCandidate = page
      .locator('div')
      .filter({ hasText: 'Native recurring charge' })
      .filter({ has: page.getByRole('button', { name: 'Defer' }) })
      .last();
    await expect(recurringCandidate).toContainText('Monthly cadence');
    await expect(recurringCandidate).toContainText('Enough occurrences');
    await recurringCandidate.getByRole('button', { name: 'Defer' }).click();
    await expect(page.getByText('Review status: Deferred')).toBeVisible();
    await page.getByRole('button', { name: 'Reopen' }).click();
    await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();
  });

  test('queues duplicate merges by score without changing the ledger until apply', async ({
    page,
  }) => {
    const accountPage = await openScoreMergeTestAccount(page);
    let transactionCount = 0;
    for (const [payee, debit, copies] of [
      ['Batch duplicate cafe', '23.45', 2],
      ['Batch duplicate market', '34.56', 2],
      ['Batch ambiguous transit', '4.56', 3],
    ] as const) {
      for (let copy = 0; copy < copies; copy++) {
        await accountPage.createSingleTransaction({ payee, debit });
        await expect(accountPage.transactionTableRow).toHaveCount(
          ++transactionCount,
        );
      }
    }
    const balanceBefore = await accountPage.accountBalance.textContent();
    await page.getByRole('button', { name: 'Review duplicates' }).click();
    const dialog = page.getByRole('dialog');
    const cafe = dialog
      .getByRole('group')
      .filter({ hasText: 'Batch duplicate cafe' });
    const market = dialog
      .getByRole('group')
      .filter({ hasText: 'Batch duplicate market' });
    const ambiguous = dialog
      .getByRole('group')
      .filter({ hasText: 'Batch ambiguous transit' });
    await expect(cafe).toContainText('Score: 95');
    await expect(ambiguous).toHaveCount(3);

    const ambiguousQueueButtons = ambiguous.getByRole('button', {
      name: 'Queue merge',
      exact: true,
    });
    await ambiguousQueueButtons.first().click();
    await expect(ambiguousQueueButtons.first()).toBeDisabled();
    await ambiguous.getByRole('button', { name: 'Unqueue merge' }).click();
    await expect(ambiguousQueueButtons.first()).toBeEnabled();

    const threshold = dialog.getByRole('spinbutton', { name: 'Minimum score' });
    const autoQueue = dialog.getByRole('button', { name: 'Queue by score' });
    await threshold.fill('96');
    await autoQueue.click();
    await expect(
      cafe.getByRole('button', { name: 'Queue merge' }),
    ).toBeEnabled();

    await cafe.getByRole('button', { name: 'Queue merge' }).click();
    await expect(
      cafe.getByRole('button', { name: 'Unqueue merge' }),
    ).toBeVisible();
    await expect(
      dialog.getByText('Finding possible duplicates…'),
    ).not.toBeVisible();
    await expect(
      market.getByRole('button', { name: 'Queue merge' }),
    ).toBeEnabled();

    await threshold.fill('95');
    await autoQueue.click();
    await expect(
      market.getByRole('button', { name: 'Unqueue merge' }),
    ).toBeVisible();
    await expect(
      ambiguous.getByRole('button', { name: 'Unqueue merge' }),
    ).toHaveCount(0);
    expect(await accountPage.accountBalance.textContent()).toBe(balanceBefore);

    await dialog.getByRole('button', { name: /^Merge queued pairs/ }).click();
    await expect(dialog.getByText(/^Merged \d+ duplicate pairs/)).toBeVisible();
    await expect(cafe).toHaveCount(0);
    await expect(market).toHaveCount(0);
    await expect(ambiguous).toHaveCount(3);
    await expect(accountPage.accountBalance).not.toHaveText(
      balanceBefore ?? '',
    );
  });

  test('attaches Amazon email details and categorizes without sharing private notes', async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await accountPage.createSingleTransaction({
      date: '01/01/2017',
      payee: 'Amazon email test',
      debit: '12.34',
      notes: 'PRIVATE-SENTINEL',
    });
    let providerRequest: unknown;
    await configureCategorizationReviewFixture(page, request => {
      providerRequest = request;
    });
    const email = {
      name: 'delivery.eml',
      mimeType: 'message/rfc822',
      buffer: Buffer.from(
        'From: order-update@amazon.com\r\nDate: Sun, 01 Jan 2017 10:00:00 -0600\r\nMessage-ID: <synthetic-message@amazon.com>\r\nSubject: Delivered 1 item: Safety Equipment\r\nContent-Type: multipart/alternative; boundary="abc"\r\n\r\n--abc\r\nContent-Type: text/plain\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nDelivered today\r\nOrder number: 000-0000000-0000001\r\n--abc--\r\n',
      ),
    };
    await page.getByRole('button', { name: 'Amazon review' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Amazon emails').setInputFiles([
      email,
      {
        name: 'invalid.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('invalid'),
      },
    ]);
    const entry = dialog.locator('article').filter({ hasText: 'delivery.eml' });
    await expect(entry).toContainText('Safety Equipment');
    await expect(entry).toContainText('Amount unknown');
    await expect(
      dialog.locator('article').filter({ hasText: 'invalid.txt' }),
    ).toContainText('Could not read');
    await expect(accountPage.getNthTransaction(0).notes).toHaveText(
      'PRIVATE-SENTINEL',
    );
    const transactionId = await entry
      .locator('option')
      .filter({ hasText: 'Amazon email test' })
      .first()
      .getAttribute('value');
    if (!transactionId) throw new Error('expected the synthetic transaction');
    await entry.getByLabel('Choose a transaction').selectOption(transactionId);
    await expect(entry).toContainText('PRIVATE-SENTINEL');
    const attach = entry.getByRole('button', {
      name: 'Attach purchase details',
    });
    await expect(attach).toBeDisabled();
    await entry
      .getByRole('checkbox', {
        name: 'I understand the amount or currency is unknown.',
      })
      .check();
    await page.screenshot({
      path: test.info().outputPath('amazon-email-desktop.png'),
    });
    await page.setViewportSize({ width: 375, height: 800 });
    await attach.scrollIntoViewIfNeeded();
    await expect(attach).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(376);
    await page.screenshot({
      path: test.info().outputPath('amazon-email-375.png'),
    });
    await attach.click();
    await expect(entry).toHaveCount(0);
    await dialog.getByLabel('Amazon emails').setInputFiles(email);
    const duplicate = dialog
      .locator('article')
      .filter({ hasText: 'delivery.eml' });
    await expect(duplicate).toContainText('Already attached to:');
    await duplicate
      .getByLabel('Choose a transaction')
      .selectOption(transactionId);
    await duplicate
      .getByRole('checkbox', {
        name: 'I understand the amount or currency is unknown.',
      })
      .check();
    await duplicate
      .getByRole('button', { name: 'Attach purchase details' })
      .click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.reload();
    await expect(accountPage.getNthTransaction(0).notes).toContainText(
      'PRIVATE-SENTINEL',
    );
    const notes = await accountPage.getNthTransaction(0).notes.textContent();
    expect(notes?.match(/Safety Equipment/g)).toHaveLength(1);
    const sourceKey = notes?.match(/\[amazon-purchase v1 ([^\]]+)\]/)?.[1];
    if (!sourceKey) {
      throw new Error('expected the persisted purchase source key');
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Auto-categorize' }).click();
    await page
      .getByRole('button', { name: 'Review eligible transactions' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Generate suggestions' }),
    ).toBeDisabled();
    await page
      .getByRole('checkbox', {
        name: 'I understand and want to generate suggestions for this run',
      })
      .check();
    await page.getByRole('button', { name: 'Generate suggestions' }).click();
    await expect(page.getByText('1 suggestions selected.')).toBeVisible();
    const serialized = JSON.stringify(providerRequest);
    const request = providerRequest as {
      candidates: Array<{ amazon?: { purchases: Array<{ summary: string }> } }>;
    };
    expect(request.candidates[0].amazon?.purchases[0].summary).toContain(
      'Safety Equipment',
    );
    expect(serialized).toContain('Safety Equipment');
    for (const privateValue of [
      'PRIVATE-SENTINEL',
      '000-0000000-0000001',
      'synthetic-message',
      'amazon.com',
      sourceKey,
    ]) {
      expect(serialized).not.toContain(privateValue);
    }
    await page.getByRole('button', { name: 'Apply 1 categories' }).click();
    await expect(
      page.getByText(/1 transactions were categorized/),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(accountPage.getNthTransaction(0).category).not.toHaveText(
      'Categorize',
    );
    await accountPage.transactionTable.click();
    await page.keyboard.press('Control+z');
    await expect(accountPage.getNthTransaction(0).category).toHaveText(
      'Categorize',
    );
    await expect(accountPage.getNthTransaction(0).notes).toContainText(
      'Safety Equipment',
    );

    await page.getByRole('button', { name: 'Auto-categorize' }).click();
    await page
      .getByRole('button', { name: 'Review eligible transactions' })
      .click();
    await page
      .getByRole('checkbox', {
        name: 'I understand and want to generate suggestions for this run',
      })
      .check();
    await page.getByRole('button', { name: 'Generate suggestions' }).click();
    await expect(page.getByText('1 suggestions selected.')).toBeVisible();
    await page.evaluate(async id => {
      await window.$send('transactions-batch-update', {
        updated: [{ id, notes: 'PRIVATE-SENTINEL edited after preview' }],
      });
    }, transactionId);
    await page.getByRole('button', { name: 'Apply 1 categories' }).click();
    await expect(
      page.getByText(/1 stale or ineligible rows were skipped/),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(accountPage.getNthTransaction(0).category).toHaveText(
      'Categorize',
    );
  });

  test('preselects unique Amazon CSV charges and leaves competing orders for review', async () => {
    const account = new URL(page.url()).pathname.match(
      /\/accounts\/([^/]+)$/,
    )?.[1];
    if (!account) throw new Error('Expected the synthetic test account.');
    await page.evaluate(async account => {
      const payee = await window.$send('payee-create', { name: 'Amazon E2E' });
      await window.$send('transactions-batch-update', {
        added: [-1175, -1829, -3200].map(amount => ({
          id: crypto.randomUUID(),
          account,
          amount,
          date: '2017-01-04',
          payee,
          imported_payee: 'Amazon E2E',
          notes: `Original ${(-amount / 100).toFixed(2)}`,
        })),
        runTransfers: false,
      });
    }, account);
    await page.reload();
    await expect(accountPage.transactionTable).toContainText('Original 32.00');
    await expect(accountPage.transactionTable).toContainText('Amazon E2E');
    const fixtureRows = await page.evaluate(async account => {
      const { data } = await window.$query(
        window.$q('transactions').filter({ account }).select('*'),
      );
      return data;
    }, account);
    expect(fixtureRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          amount: -1175,
          date: '2017-01-04',
          imported_payee: 'Amazon E2E',
        }),
      ]),
    );
    const header =
      'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status,Ship Date,Total Amount,Payment Method Type';
    await page.getByRole('button', { name: 'Amazon review' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Amazon CSV exports').setInputFiles({
      name: 'Order History.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        [
          header,
          '999-1111111-2222221,2017-01-02,USD,Test pencils,1,Closed,Shipped,2017-01-03,8.75,Visa - 0001',
          '999-1111111-2222221,2017-01-02,USD,Test erasers,1,Closed,Shipped,2017-01-04,3.00,Visa - 0001',
          '999-1111111-2222222,2017-01-02,USD,Test paper,1,Closed,Shipped,2017-01-04,18.29,Visa - 0001',
          '999-1111111-2222223,2017-01-02,USD,Test pencils holder,1,Closed,Shipped,2017-01-04,32.00,Visa - 0001',
          '999-1111111-2222224,2017-01-02,USD,Test folders,1,Closed,Shipped,2017-01-04,32.00,Visa - 0001',
        ].join('\n'),
      ),
    });
    await dialog
      .getByRole('checkbox', { name: 'This export has no refund CSV' })
      .check();
    const reviewCurrency = dialog.getByLabel(
      'Transaction currency for this review',
    );
    if (await reviewCurrency.isVisible()) {
      await expect(
        dialog.getByRole('button', { name: 'Upload and review' }),
      ).toBeDisabled();
      await reviewCurrency.selectOption('USD');
    }
    await dialog.getByRole('button', { name: 'Upload and review' }).click();
    const attach = dialog.getByRole('button', { name: 'Attach selected (2)' });
    await expect(attach).toBeEnabled();
    await expect(
      dialog
        .locator('article')
        .filter({ hasText: 'Test folders' })
        .getByRole('combobox'),
    ).toHaveValue('');
    await expect(accountPage.transactionTable).not.toContainText(
      'Summary: Test pencils',
    );
    await dialog
      .getByRole('checkbox', { name: 'Show uncertain matches first' })
      .check();
    await expect(dialog.locator('article').first()).toContainText(
      'Needs review',
    );
    const paper = dialog.locator('article').filter({ hasText: 'Test paper' });
    const includePaper = paper.getByRole('checkbox', {
      name: 'Include in batch',
    });
    await includePaper.uncheck();
    await dialog.getByRole('button', { name: 'Attach selected (1)' }).click();
    await expect(dialog.getByText('Attachments saved: 1')).toBeVisible();
    await expect(accountPage.transactionTable).not.toContainText(
      'Summary: Test paper',
    );
    await expect(paper.getByRole('combobox')).not.toHaveValue('');
    await includePaper.check();
    await dialog.getByRole('button', { name: 'Attach selected (1)' }).click();
    await expect(dialog.getByText('Attachments saved: 2')).toBeVisible();
    await expect(
      dialog.getByText('Test folders', { exact: true }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await page.reload();
    await expect(accountPage.transactionTable).toContainText(
      'Summary: Test pencils',
    );
    await expect(accountPage.transactionTable).toContainText('Test erasers');
    await expect(accountPage.transactionTable).toContainText(
      'Summary: Test paper',
    );
    await expect(accountPage.transactionTable).toContainText('Original 32.00');
    await expect(accountPage.transactionTable).not.toContainText(
      'Summary: Test folders',
    );
  });

  test('reviews the physical Amazon export, attaches a basket, and shares only product evidence', async () => {
    const testInfo = test.info();
    await accountPage.createSingleTransaction({
      date: '01/01/2017',
      payee: 'Amazon CSV test',
      debit: '12.34',
      notes: 'CSV-PRIVATE-SENTINEL',
    });
    let providerRequest: unknown;
    await configureCategorizationReviewFixture(page, request => {
      providerRequest = request;
    });
    const header =
      'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status,Shipping Address';
    const order = '999-1111111-2222222';
    const dialog = page.getByRole('dialog');
    const files = [
      {
        name: 'Order History.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          `\uFEFF${header}\n${order},2017-01-01,USD,"Synthetic pencils, blue",2,Closed,Shipped,PRIVATE ADDRESS\n${order},2017-01-01,USD,Cancelled item,1,Cancelled,Not Available,PRIVATE ADDRESS\n999-1111111-2222223,2017-01-01,USD,Zero item,0,Closed,Not Available,PRIVATE ADDRESS`,
        ),
      },
      {
        name: 'Order History.2.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          `${header}\n${order},2017-01-01,USD,Synthetic notebook,1,Closed,Shipped and Shipped,PRIVATE ADDRESS`,
        ),
      },
      {
        name: 'Refund Details.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          `Order ID,Refund Date,Currency,Refund Amount,Payment Status\n${order},2017-01-04,USD,2.50,Completed`,
        ),
      },
    ];
    const openExport = async () => {
      await page.getByRole('button', { name: 'Amazon review' }).click();
      for (const file of files) {
        await dialog.getByLabel('Amazon CSV exports').setInputFiles(file);
      }
      const reviewCurrency = dialog.getByLabel(
        'Transaction currency for this review',
      );
      if (await reviewCurrency.isVisible()) {
        await reviewCurrency.selectOption('USD');
      }
      await dialog.getByRole('button', { name: 'Upload and review' }).click();
      await expect(
        dialog.getByText(/ready for review: retail orders 1, refunds 1/i),
      ).toBeVisible();
    };
    await openExport();
    const entry = dialog
      .locator('article')
      .filter({ hasText: 'Synthetic pencils, blue' });
    await expect(
      dialog.getByText(/1 cancelled, 1 zero quantity and 0 incomplete refunds/),
    ).toBeVisible();
    await expect(
      dialog.getByText('Refund; product scope unknown'),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'View import issues' }),
    ).toHaveCount(0);
    await expect(dialog.getByText('Cancelled item')).toHaveCount(0);
    await expect(dialog.getByText('Zero item')).toHaveCount(0);
    await expect(entry).toContainText('Synthetic pencils, blue (quantity 2)');
    await expect(entry).toContainText('Synthetic notebook');
    await expect(entry).toContainText('Amount unknown');
    await expect(entry).not.toContainText('PRIVATE ADDRESS');
    await expect(accountPage.getNthTransaction(0).notes).toHaveText(
      'CSV-PRIVATE-SENTINEL',
    );
    const transactionId = await entry
      .locator('option')
      .filter({ hasText: 'Amazon CSV test' })
      .first()
      .getAttribute('value');
    if (!transactionId) throw new Error('expected the synthetic transaction');
    const transaction = accountPage.getNthTransaction(0);
    const { notes, category, debit } = transaction;
    const originalDebit = await debit.textContent();
    const originalCategory = await category.textContent();
    const attachBasket = async () => {
      await entry
        .getByLabel('Choose a transaction')
        .selectOption(transactionId);
      const attach = entry.getByRole('button', {
        name: 'Attach purchase details',
      });
      await expect(attach).toBeDisabled();
      await entry
        .getByRole('checkbox', {
          name: 'I understand the amount or currency is unknown.',
        })
        .check();
      await attach.click();
      await expect(entry).toHaveCount(0);
      await dialog.getByRole('button', { name: 'Close' }).click();
    };
    await page.screenshot({
      path: testInfo.outputPath('physical-export-desktop.png'),
    });
    await page.setViewportSize({ width: 375, height: 800 });
    await dialog.getByText(/Skipped rows:/).scrollIntoViewIfNeeded();
    await expect(dialog.getByText(/Skipped rows:/)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(376);
    await page.screenshot({
      path: testInfo.outputPath('physical-export-375.png'),
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await attachBasket();
    await expect(notes).toContainText('Synthetic notebook');
    await expect(debit).toHaveText(originalDebit ?? '');
    await expect(category).toHaveText(originalCategory ?? '');
    await accountPage.transactionTable.click();
    await page.keyboard.press('Control+z');
    await expect(notes).toHaveText('CSV-PRIVATE-SENTINEL');
    await openExport();
    await attachBasket();
    await page.reload();
    await expect(notes).toContainText('CSV-PRIVATE-SENTINEL');
    await expect(notes).toContainText('Synthetic pencils, blue (quantity 2)');
    await expect(notes).toContainText('Synthetic notebook');
    await openExport();
    await expect(entry.getByText(/Already attached to:/)).toBeVisible();
    await attachBasket();
    expect(
      (await notes.textContent())?.match(/\[amazon-purchase v1/g),
    ).toHaveLength(1);
    const sourceKey = (await notes.textContent())?.match(
      /\[amazon-purchase v1 ([^\]]+)\]/,
    )?.[1];
    if (!sourceKey) throw new Error('expected the persisted CSV source key');
    await page.getByRole('button', { name: 'Auto-categorize' }).click();
    await page
      .getByRole('button', { name: 'Review eligible transactions' })
      .click();
    await page
      .getByRole('checkbox', {
        name: 'I understand and want to generate suggestions for this run',
      })
      .check();
    await page.getByRole('button', { name: 'Generate suggestions' }).click();
    await expect(page.getByText('1 suggestions selected.')).toBeVisible();
    const request = providerRequest as {
      candidates: Array<{ amazon?: { purchases: Array<{ summary: string }> } }>;
    };
    expect(request.candidates[0].amazon?.purchases[0].summary).toContain(
      'Synthetic pencils, blue (quantity 2)',
    );
    expect(request.candidates[0].amazon?.purchases[0].summary).toContain(
      'Synthetic notebook',
    );
    const serialized = JSON.stringify(providerRequest);
    for (const privateValue of [
      'CSV-PRIVATE-SENTINEL',
      'PRIVATE ADDRESS',
      order,
      sourceKey,
    ]) {
      expect(serialized).not.toContain(privateValue);
    }
    await page.getByRole('button', { name: 'Apply 1 categories' }).click();
    await expect(
      page.getByText(/1 transactions were categorized/),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(category).not.toHaveText(originalCategory ?? '');
    await accountPage.transactionTable.click();
    await page.keyboard.press('Control+z');
    await expect(category).toHaveText(originalCategory ?? '');
    await expect(notes).toContainText('Synthetic pencils, blue (quantity 2)');
  });

  test('suggests a matching transaction for a priced Amazon email', async () => {
    const settingsPage = await navigation.goToSettingsPage();
    await settingsPage.enableExperimentalFeature('Currency support');
    const defaultCurrency = page
      .getByText('Default Currency', { exact: true })
      .locator('..');
    await defaultCurrency.getByRole('button').click();
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'USD - US Dollar ($)' })
      .click();
    accountPage = await navigation.goToAccountPage('Native finance review');
    await accountPage.createSingleTransaction({
      date: '01/01/2017',
      payee: 'Amazon priced match',
      debit: '12.34',
    });
    await page.getByRole('button', { name: 'Amazon review' }).click();
    await page.getByLabel('Amazon emails').setInputFiles({
      name: 'priced.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'From: orders@amazon.com\nDate: Sun, 01 Jan 2017 10:00:00 -0600\nSubject: Delivered: Synthetic Book\n\nOrder: 000-0000000-0000002\nOrder Total: USD 12.34',
      ),
    });
    const entry = page.locator('article').filter({ hasText: 'priced.txt' });
    await expect(
      entry.locator('optgroup[label="Possible matches"] option'),
    ).toContainText('Amazon priced match');
    await expect(entry.getByLabel('Choose a transaction')).toHaveValue('');
  });

  test('applies a reviewed Amazon allocation as native splits and undoes it', async () => {
    const settingsPage = await navigation.goToSettingsPage();
    await settingsPage.enableExperimentalFeature('Currency support');
    const defaultCurrency = page
      .getByText('Default Currency', { exact: true })
      .locator('..');
    await defaultCurrency.getByRole('button').click();
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'USD - US Dollar ($)' })
      .click();
    await expect(defaultCurrency).toContainText('USD - US Dollar ($)');

    accountPage = await navigation.goToAccountPage('Native finance review');
    await accountPage.createSingleTransaction({
      date: '01/01/2017',
      payee: 'Amazon E2E match',
      debit: '19.99',
    });
    await page.getByRole('button', { name: 'Amazon review' }).click();

    await page.getByText('Legacy JSON and structured review').click();

    await page.getByLabel('Amazon file').setInputFiles({
      name: 'amazon-e2e-order.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          orders: [
            {
              marketplace: 'amazon.com',
              externalOrderId: 'E2E-123-1234567',
              orderDate: '2017-01-01',
              currencyCode: 'USD',
              itemSubtotal: 1800,
              taxTotal: 199,
              shippingTotal: 0,
              discountTotal: 0,
              giftCardTotal: 0,
              refundTotal: 0,
              orderTotal: 1999,
            },
          ],
          shipments: [],
          items: [
            {
              externalOrderId: 'E2E-123-1234567',
              externalItemId: 'E2E-split-item',
              title: 'Native Amazon split item',
              quantity: 1,
              unitAmount: 1800,
              taxAmount: 199,
              shippingAmount: 0,
              discountAmount: 0,
              refundAmount: 0,
            },
          ],
          refunds: [],
        }),
      ),
    });

    await expect(page.getByText('Ready for review')).toBeVisible();
    await expect(
      page.getByText(/Suggested transaction: Amazon E2E match on/),
    ).toBeVisible();
    const amazonReviewDialog = page.getByRole('dialog');
    const chooseCategory = amazonReviewDialog.getByRole('button', {
      name: 'Choose category',
    });
    await expect(chooseCategory).toHaveCount(2);
    await chooseCategory.first().click();
    await page.getByTestId('Food-category-item').click();
    await chooseCategory.last().click();
    await page.getByTestId('Food-category-item').click();

    await amazonReviewDialog
      .getByRole('button', { name: 'Apply to transaction' })
      .click();
    await expect(
      amazonReviewDialog.getByText(
        /This review was applied\. Undo restores the ledger/,
      ),
    ).toBeVisible();
    await amazonReviewDialog.getByRole('button', { name: 'Close' }).click();

    await expect(accountPage.transactionTable).toContainText(
      'Native Amazon split item',
    );
    await expect(accountPage.transactionTable).toContainText(
      'Amazon E2E match',
    );
    await expect(accountPage.transactionTable).toContainText(
      'Amazon E2E-123-1234567',
    );
    await expect(accountPage.transactionTableRow).toHaveCount(3);
    await expect(accountPage.getNthTransaction(1).category).toHaveText('Food');
    await expect(accountPage.getNthTransaction(2).category).toHaveText('Food');

    await accountPage.transactionTable.click();
    await page.keyboard.press('Control+z');
    await expect(
      accountPage.transactionTableRow.filter({ hasText: 'Amazon E2E match' }),
    ).toHaveCount(1);
    await expect(accountPage.transactionTableRow).toHaveCount(1);
    await expect(accountPage.getNthTransaction(0).category).toHaveText(
      'Categorize',
    );
    await expect(accountPage.getNthTransaction(0).notes).toHaveText('');
  });
});
