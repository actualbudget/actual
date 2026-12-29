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
  let isFailing: boolean;
  let heldReplies: Array<() => void>;

  function setRows(...ids: string[]) {
    rows = ids.map(id => tx(id, 100));
  }

  // Replies carry the rows as they were when the query ran, like the real
  // backend, even when they are delivered after a later write.
  async function runQuery({ offset, limit }: QueryState) {
    const start = offset ?? 0;
    const data = rows.slice(start, start + (limit ?? rows.length));
    const shouldFail = isFailing;
    if (isHoldingReplies) {
      await new Promise<void>(resolve => heldReplies.push(resolve));
    }
    if (shouldFail) {
      throw new Error('Query failed');
    }
    return { data, dependencies: ['transactions'] };
  }

  function releaseReplies() {
    isHoldingReplies = false;
    heldReplies.forEach(release => release());
    heldReplies = [];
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
    isFailing = false;
    heldReplies = [];
    initServer({ query: runQuery });
  });

  afterEach(async () => {
    await clearServer();
  });

  it('shows a new transaction when more are requested during the refresh', async () => {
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

  it('loads the next page after the refresh when requested during it', async () => {
    setRows('a', 'b', 'c');
    const { result } = renderTransactions();
    await waitFor(() => expect(getIds(result)).toEqual(['a', 'b']));

    setRows('new', 'a', 'b', 'c', 'd', 'e');
    isHoldingReplies = true;
    pushTransactionsChanged();
    await waitFor(() => expect(result.current.isFetching).toBe(true));

    // Scrolling asks for more several times, but only one page should load.
    await act(async () => {
      const requests = [
        result.current.fetchNextPage(),
        result.current.fetchNextPage(),
      ];
      releaseReplies();
      await Promise.all(requests);
    });

    await waitFor(() => expect(result.current.isFetching).toBe(false));
    expect(getIds(result)).toEqual(['new', 'a', 'b', 'c']);
  });

  it('does not add a page to outdated rows when the refresh fails', async () => {
    setRows('a', 'b');
    const { result } = renderTransactions();
    await waitFor(() => expect(getIds(result)).toEqual(['a', 'b']));

    setRows('new', 'a', 'b');
    isHoldingReplies = true;
    isFailing = true;
    pushTransactionsChanged();
    await waitFor(() => expect(result.current.isFetching).toBe(true));
    await waitFor(() => expect(heldReplies).toHaveLength(1));
    isFailing = false;

    await act(async () => {
      const request = result.current.fetchNextPage();
      releaseReplies();
      expect(await request).toMatchObject({ isError: true, isFetching: false });
    });

    await waitFor(() => expect(result.current.isFetching).toBe(false));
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
