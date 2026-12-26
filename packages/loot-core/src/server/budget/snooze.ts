import * as monthUtils from '#shared/months';

import { getSheetBoolean } from './actions';

export async function withoutSnoozed<T extends { id: string }>(
  month: string,
  categories: T[],
): Promise<T[]> {
  const sheetName = monthUtils.sheetForMonth(month);
  const snoozed = await Promise.all(
    categories.map(({ id }) => getSheetBoolean(sheetName, `snoozed-${id}`)),
  );
  return categories.filter((_, index) => !snoozed[index]);
}
