import { send } from '@actual-app/core/platform/client/connection';
import { useQuery } from '@tanstack/react-query';

import { useServerURL } from '#components/ServerContext';

import { useMetadataPref } from './useMetadataPref';

/**
 * Whether the encryption key of the open file was generated with weaker
 * settings than new keys get, in which case generating a new key upgrades it.
 */
export function useEncryptionKeyNeedsUpgrade({ enabled = true } = {}) {
  const [encryptKeyId] = useMetadataPref('encryptKeyId');
  const serverURL = useServerURL();

  const { data } = useQuery({
    // Keyed by the key id, so the answer resets as soon as a new key exists
    queryKey: ['encryption', 'key-needs-upgrade', encryptKeyId],
    queryFn: () => send('key-needs-upgrade'),
    // The answer comes from the server
    enabled: enabled && !!encryptKeyId && !!serverURL,
    // A key never changes after it is generated
    staleTime: Infinity,
  });

  return data ?? false;
}
