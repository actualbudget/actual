import { useMemo } from 'react';

import { q } from '@actual-app/core/shared/query';
import type { TransactionFilterEntity } from '@actual-app/core/types/models';

import { useQuery } from './useQuery';

type TransactionFilterRow = Omit<TransactionFilterEntity, 'conditionsOp'> & {
  conditions_op: TransactionFilterEntity['conditionsOp'];
};

function toJS(
  rows: ReadonlyArray<TransactionFilterRow>,
): TransactionFilterEntity[] {
  const filters = rows.map(row => {
    return {
      id: row.id,
      name: row.name,
      tombstone: row.tombstone,
      conditionsOp: row.conditions_op,
      conditions: row.conditions,
    } satisfies TransactionFilterEntity;
  });
  return filters;
}

export function useTransactionFilters(): TransactionFilterEntity[] {
  const { data } = useQuery<TransactionFilterRow>(
    () => q('transaction_filters').select('*'),
    [],
  );

  return useMemo(
    () =>
      toJS(data ?? []).sort((a, b) =>
        a.name
          .trim()
          .localeCompare(b.name.trim(), undefined, { ignorePunctuation: true }),
      ),
    [data],
  );
}
