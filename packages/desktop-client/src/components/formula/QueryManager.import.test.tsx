import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TestProviders } from '#mocks';

import { QueryManager } from './QueryManager';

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
  const onQueriesChange = vi.fn();

  render(
    <QueryManager queries={{ travel: {} }} onQueriesChange={onQueriesChange} />,
    { wrapper: TestProviders },
  );

  async function importQuery(data: unknown) {
    await user.click(
      screen.getByRole('button', { name: 'Import query configuration' }),
    );
    await user.click(screen.getByRole('textbox'));
    await user.paste(JSON.stringify(data));
    await user.click(screen.getByRole('button', { name: 'Import' }));
  }

  return { user, onQueriesChange, importQuery };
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
])(
  'keeps the existing filters when an imported condition is $condition',
  async ({ condition }) => {
    const { onQueriesChange, importQuery } = setup();
    await importQuery(config);
    await importQuery({
      ...config,
      conditions: [config.conditions[0], condition],
    });

    expect(onQueriesChange).toHaveBeenCalledExactlyOnceWith({ travel: config });
    expect(screen.getByText('bus')).toBeInTheDocument();
  },
);

it('allows an empty list to clear the existing filters', async () => {
  const { onQueriesChange, importQuery } = setup();
  await importQuery(config);
  const cleared = { ...config, conditions: [] };
  await importQuery(cleared);

  expect(onQueriesChange).toHaveBeenLastCalledWith({ travel: cleared });
  expect(screen.queryByText('bus')).not.toBeInTheDocument();
});
