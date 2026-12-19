import { useEffect, useState } from 'react';

import * as monthUtils from '@actual-app/core/shared/months';

import { useOnVisible } from './useOnVisible';

const CHECK_INTERVAL_MS = 60_000;

/**
 * The current month, kept up to date while the page stays open: it is
 * re-read every minute and whenever the page or app comes back into view, so
 * a view left open across the end of a month picks up the new one.
 */
export function useCurrentMonth(): string {
  const [currentMonth, setCurrentMonth] = useState(monthUtils.currentMonth);

  function refresh() {
    setCurrentMonth(monthUtils.currentMonth());
  }

  useOnVisible(refresh);

  useEffect(() => {
    const interval = setInterval(refresh, CHECK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  return currentMonth;
}
