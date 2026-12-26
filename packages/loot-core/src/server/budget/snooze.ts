import * as monthUtils from '#shared/months';

import { getSheetBoolean } from './actions';

export function isSnoozed(month: string, categoryId: string): Promise<boolean> {
  return getSheetBoolean(
    monthUtils.sheetForMonth(month),
    `snoozed-${categoryId}`,
  );
}

export async function withoutSnoozed<T extends { id: string }>(
  month: string,
  categories: T[],
): Promise<T[]> {
  const snoozed = await Promise.all(
    categories.map(({ id }) => isSnoozed(month, id)),
  );
  return categories.filter((_, index) => !snoozed[index]);
}
