import {
  clearServer,
  initServer,
  serverPush,
} from '@actual-app/core/platform/client/connection';
import { q } from '@actual-app/core/shared/query';
import type { QueryState } from '@actual-app/core/shared/query';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { act, renderHook, waitFor } from '@testing-library/react';

import { resetTestProviders, TestProviders } from '#mocks';

import {
  calculateRunningBalancesTopDown,
  useTransactions,
} from './useTransactions';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

function tx(id: string, amount: number, parent_id?: string) {
  return { id, amount, parent_id } as TransactionEntity;
}

describe('calculateRunningBalancesTopDown', () => {
  it('full history: last balance equals its own amount', () => {
    const balances = calculateRunningBalancesTopDown(
      [tx('a', 100), tx('b', -50), tx('c', 200)],
      'none',
      250,
    );

    expect(Object.fromEntries(balances)).toEqual({ a: 250, b: 150, c: 200 });
  });

  it('does not reset the last balance to its amount when older transactions are not in the list', () => {
    // An older transaction (e.g. reconciled and hidden) contributes 1000.
    const balances = calculateRunningBalancesTopDown(
      [tx('a', 100), tx('b', -10)],
      'none',
      1090,
    );

    expect(Object.fromEntries(balances)).toEqual({ a: 1090, b: 990 });
  });

  it('skips split children when splits is "all"', () => {
    const balances = calculateRunningBalancesTopDown(
      [tx('p', -30), tx('c1', -10, 'p'), tx('c2', -20, 'p'), tx('o', 100)],
      'all',
      70,
    );

    expect(Object.fromEntries(balances)).toEqual({ p: 70, o: 100 });
  });
});

describe('useTransactions refreshing after a sync event', () => {
  const query = q('transactions').select('*');
  const PAGE_SIZE = 2;

  let rows: TransactionEntity[];
  let isHoldingReplies: boolean;
  let heldReplies: Array<() => void>;

  function setRows(...ids: string[]) {
    rows = ids.map(id => tx(id, 100));
  }

  // Replies carry the rows as they were when the query ran, like the real
  // backend, even when they are delivered after a later write.
  async function runQuery({ offset, limit }: QueryState) {
    const start = offset ?? 0;
    const data = rows.slice(start, start + (limit ?? rows.length));
    if (isHoldingReplies) {
      await new Promise<void>(resolve => heldReplies.push(resolve));
    }
    return { data, dependencies: ['transactions'] };
  }

  function releaseHeldReplies() {
    const replies = heldReplies;
    heldReplies = [];
    replies.forEach(release => release());
  }

  function releaseReplies() {
    isHoldingReplies = false;
    releaseHeldReplies();
  }

  function pushTransactionsChanged() {
    serverPush('sync-event', { type: 'applied', tables: ['transactions'] });
  }

  function renderTransactions() {
    return renderHook(
      () => useTransactions({ query, options: { pageSize: PAGE_SIZE } }),
      { wrapper: TestProviders },
    );
  }

  type Rendered = ReturnType<typeof renderTransactions>['result'];

  function getIds(result: Rendered) {
    return result.current.transactions.map(t => t.id);
  }

  beforeEach(() => {
    resetTestProviders();
    isHoldingReplies = false;
    heldReplies = [];
    initServer({ query: runQuery });
  });

  afterEach(async () => {
    await clearServer();
  });

  it('shows a new transaction when the end of a fully loaded list is reached mid-refresh', async () => {
    setRows('old');
    const { result } = renderTransactions();
    await waitFor(() => expect(getIds(result)).toEqual(['old']));

    setRows('new', 'old');
    isHoldingReplies = true;
    pushTransactionsChanged();
    await waitFor(() => expect(heldReplies).toHaveLength(1));

    await act(async () => {
      void result.current.fetchNextPage();
      releaseReplies();
    });

    await waitFor(() => expect(result.current.isFetching).toBe(false));
    expect(getIds(result)).toEqual(['new', 'old']);
  });

  it('shows a new transaction and the next page when more are requested mid-refresh', async () => {
    setRows('a', 'b', 'c', 'd');
    const { result } = renderTransactions();
    await waitFor(() => expect(getIds(result)).toEqual(['a', 'b']));

    setRows('new', 'a', 'b', 'c', 'd');
    isHoldingReplies = true;
    pushTransactionsChanged();
    await waitFor(() => expect(heldReplies).toHaveLength(1));

    await act(async () => {
      void result.current.fetchNextPage();
      releaseReplies();
    });

    await waitFor(() => expect(getIds(result)).toEqual(['new', 'a', 'b', 'c']));
  });

  it('shows a new transaction that is saved during the first load', async () => {
    setRows('old');
    isHoldingReplies = true;
    const { result } = renderTransactions();
    await waitFor(() => expect(heldReplies).toHaveLength(1));

    setRows('new', 'old');
    pushTransactionsChanged();
    await act(async () => releaseReplies());

    await waitFor(() => expect(result.current.isFetching).toBe(false));
    expect(getIds(result)).toEqual(['new', 'old']);
  });

  it('loads the next page when another refresh interrupts loading it', async () => {
    setRows('a', 'b', 'c', 'd');
    const { result } = renderTransactions();
    await waitFor(() => expect(getIds(result)).toEqual(['a', 'b']));

    isHoldingReplies = true;
    pushTransactionsChanged();
    await waitFor(() => expect(heldReplies).toHaveLength(1));

    // The first refresh finishes, so the next page starts loading
    await act(async () => {
      void result.current.fetchNextPage();
      releaseHeldReplies();
    });
    await waitFor(() => expect(result.current.isFetchingNextPage).toBe(true));

    setRows('new', 'a', 'b', 'c', 'd');
    pushTransactionsChanged();
    await waitFor(() => expect(result.current.isFetchingNextPage).toBe(false));
    await act(async () => releaseReplies());

    await waitFor(() => expect(getIds(result)).toEqual(['new', 'a', 'b', 'c']));
  });

  it('does not request the next page again when loading it fails', async () => {
    setRows('a', 'b', 'c');
    const { result } = renderTransactions();
    await waitFor(() => expect(getIds(result)).toEqual(['a', 'b']));

    const failingQuery = vi.fn().mockRejectedValue(new Error('Query failed'));
    initServer({ query: failingQuery });
    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(failingQuery).toHaveBeenCalledTimes(1);
    expect(getIds(result)).toEqual(['a', 'b']);
  });

  it('still loads the next page when nothing is refreshing', async () => {
    setRows('a', 'b', 'c');
    const { result } = renderTransactions();
    await waitFor(() => expect(getIds(result)).toEqual(['a', 'b']));

    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(getIds(result)).toEqual(['a', 'b', 'c']));
  });
});
