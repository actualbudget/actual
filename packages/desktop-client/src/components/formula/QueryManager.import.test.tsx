import type { ComponentProps } from 'react';

import {
  clearServer,
  initServer,
} from '@actual-app/core/platform/client/connection';
import { Condition } from '@actual-app/core/server/rules/condition';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createTestAppStore, TestProviders } from '#mocks';

import { QueryManager } from './QueryManager';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

beforeEach(() => {
  initServer({
    'account-groups-get': async () => [],
    'rule-validate': async ({ conditions }) => {
      try {
        for (const { op, field, value, options } of conditions ?? []) {
          new Condition(op, field, value, options);
        }
        return { error: null };
      } catch {
        return { error: { conditionErrors: ['invalid'], actionErrors: [] } };
      }
    },
  });
});

afterEach(clearServer);

function delayValidation() {
  let finish!: () => void;
  const pending = new Promise<void>(resolve => {
    finish = resolve;
  });
  initServer({
    'account-groups-get': async () => [],
    'rule-validate': async () => {
      await pending;
      return { error: null };
    },
  });
  return () => act(async () => finish());
}

const config = {
  conditions: [
    { field: 'notes', op: 'contains', value: 'train' },
    { field: 'notes', op: 'contains', value: 'bus' },
  ],
  conditionsOp: 'or',
  timeFrame: { start: '2016-12-01', end: '2017-01-31', mode: 'static' },
};

type Queries = ComponentProps<typeof QueryManager>['queries'];

function setup(initialQueries: Queries = { travel: {} }) {
  const user = userEvent.setup();
  const store = createTestAppStore();
  let queries = initialQueries;
  const onQueriesChange = vi.fn();

  const editor = () => (
    <TestProviders store={store}>
      <QueryManager
        queries={queries}
        onQueriesChange={update => {
          queries = update(queries);
          onQueriesChange(queries);
        }}
      />
    </TestProviders>
  );
  const { rerender } = render(editor());

  function setQueries(next: Queries) {
    queries = next;
    rerender(editor());
  }

  async function importQuery(data: unknown) {
    await user.click(
      screen.getAllByRole('button', { name: 'Import query configuration' })[0],
    );
    await user.click(screen.getByRole('textbox'));
    await user.paste(JSON.stringify(data));
    await user.click(screen.getByRole('button', { name: 'Import' }));
  }

  return { user, store, onQueriesChange, importQuery, setQueries };
}

it('keeps imported filters and their operator when changing the query period', async () => {
  const { user, onQueriesChange, importQuery } = setup();
  await importQuery(config);

  expect(onQueriesChange).toHaveBeenCalledExactlyOnceWith({ travel: config });
  await user.click(screen.getByRole('button', { name: 'Static' }));

  expect(onQueriesChange).toHaveBeenLastCalledWith({
    travel: {
      conditions: config.conditions,
      conditionsOp: 'or',
      timeFrame: expect.objectContaining({ mode: 'sliding-window' }),
    },
  });
});

it('preserves edits to another query during import validation', async () => {
  const finish = delayValidation();
  const travel = {};
  const { importQuery, setQueries, onQueriesChange } = setup({
    travel,
    food: { conditionsOp: 'and' },
  });
  await importQuery(config);
  expect(onQueriesChange).not.toHaveBeenCalled();

  const food = { conditionsOp: 'or' } as const;
  setQueries({ travel, food });
  await finish();

  expect(onQueriesChange).toHaveBeenCalledExactlyOnceWith({
    travel: config,
    food,
  });
});

it('ignores a pending import when its query is removed and recreated', async () => {
  const finish = delayValidation();
  const { importQuery, setQueries, onQueriesChange } = setup();
  await importQuery(config);
  setQueries({});
  setQueries({ travel: {} });
  await finish();

  expect(onQueriesChange).not.toHaveBeenCalled();
  expect(screen.queryByText('bus')).not.toBeInTheDocument();
});

it('keeps the import dialog open until the filters are ready to edit', async () => {
  const finish = delayValidation();
  const { user, importQuery, onQueriesChange } = setup();
  await importQuery(config);

  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Import is running...')).toBeVisible();
  const submit = dialog.getByRole('button', { name: 'Import' });
  expect(submit).toHaveFocus();
  expect(submit).toHaveAttribute('aria-disabled', 'true');
  expect(dialog.getByRole('textbox')).toHaveAttribute('readonly');
  expect(onQueriesChange).not.toHaveBeenCalled();

  await finish();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Static' }));
  expect(onQueriesChange).toHaveBeenLastCalledWith({
    travel: expect.objectContaining({
      conditions: config.conditions,
      conditionsOp: 'or',
    }),
  });
});

it('keeps a later date edit when the user cancels a pending import', async () => {
  const finish = delayValidation();
  const { user, importQuery, onQueriesChange } = setup();
  await importQuery(config);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await user.click(screen.getByRole('button', { name: 'Live' }));
  await finish();

  expect(onQueriesChange).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('bus')).not.toBeInTheDocument();
});

async function importWhileAddingFilter() {
  const finishFilter = delayValidation();
  const { user, importQuery, onQueriesChange } = setup();
  await user.click(screen.getByRole('button', { name: 'Filter' }));
  await user.click(screen.getByText('Cleared'));
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  await user.keyboard('{Escape}');

  const finishImport = delayValidation();
  await importQuery(config);
  return { user, onQueriesChange, finishFilter, finishImport };
}

it.each(['before', 'after'])(
  'keeps the import when a previous filter finishes %s import validation',
  async order => {
    const { onQueriesChange, finishFilter, finishImport } =
      await importWhileAddingFilter();
    if (order === 'before') {
      await finishFilter();
      await finishImport();
    } else {
      await finishImport();
      await finishFilter();
    }

    expect(onQueriesChange).toHaveBeenCalledExactlyOnceWith({ travel: config });
    expect(screen.getByText('bus')).toBeVisible();
  },
);

it('keeps the earlier filter if the import is cancelled', async () => {
  const { user, onQueriesChange, finishFilter, finishImport } =
    await importWhileAddingFilter();
  await finishFilter();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await finishImport();

  expect(onQueriesChange).toHaveBeenCalledTimes(1);
  expect(screen.getByText('cleared')).toBeVisible();
  expect(screen.queryByText('bus')).not.toBeInTheDocument();
});

it('rejects an unknown date mode without changing the query', async () => {
  const { store, importQuery, onQueriesChange } = setup();
  await importQuery({
    ...config,
    timeFrame: { ...config.timeFrame, mode: 'unknown' },
  });

  expect(onQueriesChange).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Live' })).toBeInTheDocument();
  expect(store.getState().notifications.notifications).toMatchObject([
    { type: 'error' },
  ]);
});

it.each([
  { condition: null },
  { condition: 'bus' },
  { condition: [] },
  { condition: { field: 'notes', op: 1 } },
  { condition: { op: 'contains', value: 'bus' } },
  { condition: { field: 'notes', op: 'contains', value: { text: 'bus' } } },
  { condition: { field: 'account', op: 'contains', value: { name: 'a' } } },
  { condition: { field: 'account', op: 'onBudget', value: ['a', null] } },
  { condition: { field: 'account', op: 'is', value: ['a', 'b'] } },
  { condition: { field: 'payee', op: 'oneOf', value: ['a', { id: 'b' }] } },
  {
    condition: { field: 'notes', op: 'isbetween', value: { num1: 1, num2: 2 } },
  },
  { condition: { field: 'amount', op: 'isbetween', value: { num1: 1 } } },
  { condition: { field: 'date', op: 'is', value: '2017-02-30' } },
  {
    condition: {
      field: 'date',
      op: 'is',
      value: { frequency: 'weekly', start: 'invalid' },
    },
  },
  {
    condition: {
      field: 'date',
      op: 'is',
      value: { frequency: 'weekly', start: '2017-01-01', num1: 1, num2: 2 },
    },
  },
  { condition: { field: 'cleared', op: 'is', value: 'false' } },
  { condition: { ...config.conditions[0], customName: { text: 'train' } } },
])(
  'keeps the existing filters when an imported condition is $condition',
  async ({ condition }) => {
    const { store, onQueriesChange, importQuery } = setup();
    await importQuery(config);
    await importQuery({
      ...config,
      conditions: [config.conditions[0], condition],
    });

    expect(onQueriesChange).toHaveBeenCalledExactlyOnceWith({ travel: config });
    expect(screen.getByText('bus')).toBeInTheDocument();
    expect(store.getState().notifications.notifications).toMatchObject([
      { type: 'error', message: 'Invalid JSON. Please check your input.' },
    ]);
  },
);

it('round-trips account selections retained by budget filters', async () => {
  const travel: Queries[string] = {
    conditions: [
      { field: 'account', op: 'onBudget', value: ['a', 'b'] },
      { field: 'account', op: 'offBudget', value: ['c'] },
    ],
  };
  const { user, importQuery, onQueriesChange } = setup({ travel });
  await user.click(
    screen.getByRole('button', { name: 'Export query configuration' }),
  );
  const exported = JSON.parse(await navigator.clipboard.readText());
  expect(exported.conditions).toEqual(travel.conditions);
  await importQuery(exported);
  expect(onQueriesChange).toHaveBeenCalledExactlyOnceWith({ travel: exported });
});

it('accepts lists, ranges and filters without a selection', async () => {
  const { onQueriesChange, importQuery } = setup();
  const query = {
    ...config,
    conditions: [
      { field: 'payee', op: 'oneOf', value: ['a', 'b'] },
      { field: 'amount', op: 'isbetween', value: { num1: 0, num2: 500 } },
      {
        field: 'date',
        op: 'isbetween',
        value: { num1: '2016-12-01', num2: '2016-12-31' },
      },
      { field: 'category', op: 'is', value: null },
      { field: 'date', op: 'is', value: '2017' },
      { field: 'date', op: 'is', value: '2017-01' },
      {
        field: 'date',
        op: 'is',
        value: { frequency: 'weekly', start: '2017-01-01' },
      },
      { field: 'account', op: 'onBudget' },
      { field: 'cleared', op: 'is', value: false },
    ],
  };
  await importQuery(query);

  expect(onQueriesChange).toHaveBeenCalledExactlyOnceWith({ travel: query });
});

it('allows an empty list to clear the existing filters', async () => {
  const { onQueriesChange, importQuery } = setup();
  await importQuery(config);
  const cleared = { ...config, conditions: [] };
  await importQuery(cleared);

  expect(onQueriesChange).toHaveBeenLastCalledWith({ travel: cleared });
  expect(screen.queryByText('bus')).not.toBeInTheDocument();
});
