import { useFeatureFlag } from '#hooks/useFeatureFlag';

import { AccountsPage } from './AccountsPage';
import { AccountsPageRedesign } from './AccountsPageRedesign';

export function AccountsPageRoute() {
  const isRedesignEnabled = useFeatureFlag('newSidebarUI');

  return isRedesignEnabled ? <AccountsPageRedesign /> : <AccountsPage />;
}
