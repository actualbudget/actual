import { useState } from 'react';

import type { Query } from '@actual-app/core/shared/query';

import { useFormat } from '#hooks/useFormat';
import * as queries from '#queries';

import { useDebouncedCallback } from './useDebouncedCallback';

type UseTransactionsSearchProps = {
  updateQuery: (updateFn: (searchQuery: Query) => Query) => void;
  resetQuery: () => void;
  dateFormat: string;
  delayMs?: number;
};
type UseTransactionsSearchResult = {
  isSearching: boolean;
  search: (searchText: string) => void;
};

export function useTransactionsSearch({
  updateQuery,
  resetQuery,
  dateFormat,
  delayMs = 150,
}: UseTransactionsSearchProps): UseTransactionsSearchResult {
  const [isSearching, setIsSearching] = useState(false);
  const currencySymbol = useFormat().currency.symbol;

  const search = useDebouncedCallback((searchText: string) => {
    resetQuery();
    if (searchText !== '') {
      updateQuery(previousQuery =>
        queries.transactionsSearch(
          previousQuery,
          searchText,
          dateFormat,
          currencySymbol,
        ),
      );
    }
    setIsSearching(searchText !== '');
  }, delayMs);

  return { isSearching, search };
}
