import { useEffect, useState } from 'react';

import { send } from '@actual-app/core/platform/client/connection';
import { q } from '@actual-app/core/shared/query';

import { aqlQuery } from '#queries/aqlQuery';

export type CleanupGroup = { id: string; name: string };

async function fetchCleanupGroups(): Promise<CleanupGroup[]> {
  const result = await aqlQuery(
    q('cleanup_groups').filter({ tombstone: false }).select(['id', 'name']),
  );
  const rows = Array.isArray(result.data) ? result.data : [];
  return rows.flatMap(row =>
    row && typeof row.id === 'string' && typeof row.name === 'string'
      ? [{ id: row.id, name: row.name }]
      : [],
  );
}

export function useCleanupGroups() {
  const [groups, setGroups] = useState<CleanupGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchCleanupGroups().then(fetched => {
      setGroups(fetched);
      setLoading(false);
    });
  }, []);

  async function createGroup(name: string) {
    const { id } = await send('budget/create-cleanup-group', { name });
    setGroups(await fetchCleanupGroups());
    return id;
  }

  return { groups, loading, createGroup };
}
