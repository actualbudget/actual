import {
  initServer,
  serverPush,
} from '@actual-app/core/platform/client/connection';
import { act, render, renderHook, screen } from '@testing-library/react';

import { useSheetValue } from '#hooks/useSheetValue';
import { SpreadsheetProvider, useSpreadsheet } from '#hooks/useSpreadsheet';
import { uncategorizedCount } from '#spreadsheet/bindings';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

function createFakeBackend() {
  const registeredQueryCells = new Set<string>();
  const replayedForBudgets: Array<string | undefined> = [];
  let count = 0;

  function pushCells() {
    serverPush(
      'cells-changed',
      [...registeredQueryCells].map(name => ({ name, value: count })),
    );
  }

  initServer({
    'create-query': async ({ sheetName, name, budgetId }) => {
      replayedForBudgets.push(budgetId);
      registeredQueryCells.add(`${sheetName}!${name}`);
      pushCells();
      return 'ok';
    },
    'get-cell': async ({ sheetName, name }) => ({
      name: `${sheetName}!${name}`,
      value: count,
    }),
  });

  return {
    restart() {
      registeredQueryCells.clear();
      serverPush('backend-reconnected', { budgetId: 'budget-1' });
    },
    replayedForBudgets,
    setCount(newCount: number) {
      count = newCount;
      pushCells();
    },
  };
}

function UncategorizedCount() {
  const count = useSheetValue(uncategorizedCount());
  return <div>{String(count)}</div>;
}

describe('useSpreadsheet', () => {
  it('only reports a cell ready after a successful read while still bound', async () => {
    const error = new Error('Failed to read cell');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    initServer({
      'get-cell': async () => {
        throw error;
      },
    });
    const { result } = renderHook(useSpreadsheet, {
      wrapper: SpreadsheetProvider,
    });
    const sheet = result.current;
    const ready = () => sheet.waitForBoundCell('budget', 'amount');
    expect(await ready()).toBe(false);
    const unbind = sheet.bind('budget', 'amount', vi.fn());
    expect(await ready()).toBe(false);
    expect(log).toHaveBeenCalledWith('Error loading spreadsheet cell:', error);
    log.mockRestore();
    unbind();

    createFakeBackend();
    const cancel = sheet.bind('budget', 'amount', vi.fn());
    const waiting = ready();
    cancel();
    expect(await waiting).toBe(false);
    const cleanup = sheet.bind('budget', 'amount', vi.fn());
    expect(await ready()).toBe(true);
    cleanup();
  });

  it('keeps query cells live after the backend is replaced', async () => {
    const backend = createFakeBackend();

    render(
      <SpreadsheetProvider>
        <UncategorizedCount />
      </SpreadsheetProvider>,
    );
    expect(await screen.findByText('0')).toBeVisible();

    await act(async () => backend.setCount(1));
    expect(await screen.findByText('1')).toBeVisible();

    await act(async () => backend.restart());
    await act(async () => backend.setCount(2));
    expect(await screen.findByText('2')).toBeVisible();
    expect(backend.replayedForBudgets).toEqual([undefined, 'budget-1']);
  });
});
