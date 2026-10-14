import * as monthUtils from '@actual-app/core/shared/months';

import { useDateFormat } from '#hooks/useDateFormat';

/** Formats a yyyy-MM-dd day with the user's date preference, without a time zone shift. */
export function useFormatDate() {
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  return (day: string) => monthUtils.format(day, dateFormat);
}
