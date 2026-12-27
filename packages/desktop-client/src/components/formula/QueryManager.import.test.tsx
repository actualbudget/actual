import {
  clearServer,
  initServer,
} from '@actual-app/core/platform/client/connection';
import { Condition } from '@actual-app/core/server/rules/condition';
import { render, screen } from '@testing-library/react';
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

const config = {
  conditions: [
    { field: 'notes', op: 'contains', value: 'train' },
    { field: 'notes', op: 'contains', value: 'bus' },
  ],
  conditionsOp: 'or',
  timeFrame: { start: '2016-12-01', end: '2017-01-31', mode: 'static' },
};

function setup() {
  const user = userEvent.setup();
  const store = createTestAppStore();
  const onQueriesChange = vi.fn();

  render(
    <TestProviders store={store}>
      <QueryManager
        queries={{ travel: {} }}
        onQueriesChange={onQueriesChange}
      />
    </TestProviders>,
  );

  async function importQuery(data: unknown) {
    await user.click(
      screen.getByRole('button', { name: 'Import query configuration' }),
    );
    await user.click(screen.getByRole('textbox'));
    await user.paste(JSON.stringify(data));
    await user.click(screen.getByRole('button', { name: 'Import' }));
  }

  return { user, store, onQueriesChange, importQuery };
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

it.each([
  { condition: null },
  { condition: 'bus' },
  { condition: [] },
  { condition: { field: 'notes', op: 1 } },
  { condition: { op: 'contains', value: 'bus' } },
  { condition: { field: 'notes', op: 'contains', value: { text: 'bus' } } },
  { condition: { field: 'account', op: 'contains', value: { name: 'a' } } },
  { condition: { field: 'payee', op: 'oneOf', value: ['a', { id: 'b' }] } },
  {
    condition: { field: 'notes', op: 'isbetween', value: { num1: 1, num2: 2 } },
  },
  { condition: { field: 'amount', op: 'isbetween', value: { num1: 1 } } },
  { condition: { field: 'date', op: 'is', value: '2017-02-30' } },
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
