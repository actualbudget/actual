import { useEffect, useState } from 'react';

import { send } from '@actual-app/core/platform/client/connection';
import type { BankSyncProviderStatus } from '@actual-app/core/types/models';

import { useAdjustStateOnChange } from './useAdjustStateOnChange';
import { useSyncServerStatus } from './useSyncServerStatus';

export function useSimpleFinStatus() {
  const [simpleFinStatus, setSimpleFinStatus] =
    useState<BankSyncProviderStatus>({});
  const [isLoading, setIsLoading] = useState(false);
  const status = useSyncServerStatus();

  const isOnline = status === 'online';
  useAdjustStateOnChange(() => {
    setSimpleFinStatus({});
    setIsLoading(isOnline);
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline) {
      return;
    }

    void send('simplefin-status').then(results => {
      setSimpleFinStatus(results);
      setIsLoading(false);
    });
  }, [isOnline]);

  return {
    simpleFinStatus,
    setSimpleFinStatus,
    isLoading,
  };
}
