import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TestProviders } from '#mocks';

import { QueryManager } from './QueryManager';

it('keeps imported filters and their operator when changing the query period', async () => {
  const user = userEvent.setup();
  const onQueriesChange = vi.fn();
  const conditions = [
    { field: 'notes', op: 'contains', value: 'train' },
    { field: 'notes', op: 'contains', value: 'bus' },
  ];
  const config = {
    conditions,
    conditionsOp: 'or',
    timeFrame: { start: '2016-12-01', end: '2017-01-31', mode: 'static' },
  };

  render(
    <QueryManager queries={{ travel: {} }} onQueriesChange={onQueriesChange} />,
    { wrapper: TestProviders },
  );

  await user.click(
    screen.getByRole('button', { name: 'Import query configuration' }),
  );
  await user.click(screen.getByRole('textbox'));
  await user.paste(JSON.stringify(config));
  await user.click(screen.getByRole('button', { name: 'Import' }));

  expect(onQueriesChange).toHaveBeenCalledExactlyOnceWith({ travel: config });
  await user.click(screen.getByRole('button', { name: 'Static' }));

  expect(onQueriesChange).toHaveBeenLastCalledWith({
    travel: {
      conditions,
      conditionsOp: 'or',
      timeFrame: expect.objectContaining({ mode: 'sliding-window' }),
    },
  });
});
