import type { Locator, Page } from '@playwright/test';

/** Adds groups in which only a, b and e have money available. */
export async function addReorderFixture(page: Page) {
  await page.evaluate(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { $send, __TANSTACK_QUERY_CLIENT__: queryClient } = window as any;
    // The month the app takes for the current one under Playwright
    const month = '2017-01';
    for (const [name, categories] of [
      ['One', ['a', 'b', 'c']],
      ['Two', ['d']],
      ['Three', ['e', 'f']],
    ] as const) {
      const groupId = await $send('category-group-create', { name });
      // A new category goes to the top of its group
      for (const category of [...categories].reverse()) {
        const id = await $send('category-create', {
          name: category,
          groupId,
        });
        if (['a', 'b', 'e'].includes(category)) {
          await $send('budget/budget-amount', {
            category: id,
            month,
            amount: 1000,
          });
        }
      }
    }
    await queryClient.invalidateQueries({
      queryKey: ['categories', 'lists'],
    });
  });
  return getReorderFixture(page);
}

/** The saved order of the groups added by addReorderFixture. */
export async function getReorderFixture(page: Page) {
  return page.evaluate(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { grouped } = await (window as any).$send('get-categories');
    return (
      grouped as Array<{ name: string; categories: Array<{ name: string }> }>
    )
      .filter(({ name }) => ['One', 'Two', 'Three'].includes(name))
      .map(
        ({ name, categories }) =>
          `${name}: ${categories.map(category => category.name).join(', ')}`,
      );
  });
}

/** Drags a row and drops it just inside the top or bottom edge of another. */
export async function dragToEdge(
  source: Locator,
  target: Locator,
  edge: 'top' | 'bottom',
) {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error('The drop target is not on screen');
  }
  const x = box.x + 40;
  const y = edge === 'top' ? box.y + 3 : box.y + box.height - 3;
  const { mouse } = source.page();
  await source.hover();
  await mouse.down();
  await mouse.move(x, y, { steps: 10 });
  // The app takes the drop position from the last drag-over it has rendered,
  // so let it catch up with the pointer before dropping
  for (let i = 1; i <= 5; i++) {
    await mouse.move(x + i, y);
    await source.page().evaluate(
      () =>
        new Promise<void>(resolve => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
    );
  }
  await mouse.up();
}

export async function getExpenseGroupNames(page: Page) {
  return page.evaluate(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { grouped } = await (window as any).$send('get-categories');
    return (grouped as Array<{ name: string; is_income?: boolean }>)
      .filter(group => !group.is_income)
      .map(group => group.name);
  });
}
