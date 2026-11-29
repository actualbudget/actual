import { useSyncedPref } from './useSyncedPref';

/**
 * Whether the tracking budget is in spending-only mode: budgeted amounts,
 * balances and budget-based figures are hidden, leaving only what was actually
 * spent and received.
 */
export function useTrackingSpendingOnly(): boolean {
  const [budgetType] = useSyncedPref('budgetType');
  const [spendingOnly] = useSyncedPref('trackingSpendingOnly');
  return budgetType === 'tracking' && String(spendingOnly) === 'true';
}
