import { configure, getConfig, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TestProviders } from '#mocks';

import { DateSelect } from './DateSelect';

const { eventWrapper: settleReactAfterEvent } = getConfig();

function stopSettlingReactBetweenEvents() {
  configure({ eventWrapper: dispatchEvent => dispatchEvent() });
}

describe('DateSelect', () => {
  afterEach(() => {
    configure({ eventWrapper: settleReactAfterEvent });
  });

  it('saves the whole date when tabbing away right after the last digit', async () => {
    const user = userEvent.setup({ delay: null });
    const onSelect = vi.fn();
    render(
      <>
        <DateSelect
          value="2017-01-01"
          dateFormat="MM/dd/yyyy"
          inputProps={{ 'aria-label': 'Date' }}
          onSelect={onSelect}
        />
        <input aria-label="Next field" />
      </>,
      { wrapper: TestProviders },
    );
    await user.clear(screen.getByLabelText('Date'));

    stopSettlingReactBetweenEvents();
    await user.keyboard('12/20/2016{Tab}');

    expect(screen.getByLabelText('Next field')).toHaveFocus();
    expect(screen.getByLabelText('Date')).toHaveValue('12/20/2016');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('2016-12-20');
  });
});
