import { useQuery, useQueryClient } from '@tanstack/react-query';

import { payeeQueries } from '#payees';

import { useOnVisible } from './useOnVisible';

export function useNearbyPayees({ enabled }: { enabled: boolean }) {
  const queryClient = useQueryClient();
  const nearbyQuery = payeeQueries.listNearby();
  const query = useQuery({
    ...nearbyQuery,
    enabled,
  });

  // The position can change while the screen stays open, and the native
  // location request can fail transiently. Refresh the list when the app
  // comes back instead of keeping the first answer for the whole session.
  // The promise is returned so the hook's overlap guard stays active until
  // the refetch finishes.
  useOnVisible(
    () => queryClient.invalidateQueries({ queryKey: nearbyQuery.queryKey }),
    { isEnabled: enabled },
  );

  return query;
}
