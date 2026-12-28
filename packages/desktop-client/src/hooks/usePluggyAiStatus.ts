import { useEffect, useState } from 'react';

import { send } from '@actual-app/core/platform/client/connection';
import type { BankSyncProviderStatus } from '@actual-app/core/types/models';

import { useAdjustStateOnChange } from './useAdjustStateOnChange';
import { useSyncServerStatus } from './useSyncServerStatus';

export function usePluggyAiStatus() {
  const [pluggyAiStatus, setPluggyAiStatus] = useState<BankSyncProviderStatus>(
    {},
  );
  const [isLoading, setIsLoading] = useState(false);
  const status = useSyncServerStatus();

  const isOnline = status === 'online';
  useAdjustStateOnChange(() => {
    setPluggyAiStatus({});
    setIsLoading(isOnline);
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline) {
      return;
    }

    void send('pluggyai-status').then(results => {
      setPluggyAiStatus(results);
      setIsLoading(false);
    });
  }, [isOnline]);

  return {
    pluggyAiStatus,
    setPluggyAiStatus,
    isLoading,
  };
}
