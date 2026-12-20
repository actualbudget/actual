import { SlotSidebar } from '#components/budget/envelope/SlotSidebar';
import { useSyncedPref } from '#hooks/useSyncedPref';

/** Uses the same indentation as the native currency labels. */
export function BaseSlotSidebar() {
  const [budgetCurrency = ''] = useSyncedPref('defaultCurrencyCode');
  return <SlotSidebar label={budgetCurrency} />;
}
