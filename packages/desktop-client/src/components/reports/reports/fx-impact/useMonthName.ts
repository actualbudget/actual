import * as monthUtils from '@actual-app/core/shared/months';

import { useLocale } from '#hooks/useLocale';

export function useMonthName(month: string) {
  const locale = useLocale();
  return monthUtils.format(month, 'MMMM yyyy', locale);
}
