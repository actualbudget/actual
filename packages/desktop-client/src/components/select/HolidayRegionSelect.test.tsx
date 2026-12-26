import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TestProviders } from '#mocks';

import { HolidayRegionSelect } from './HolidayRegionSelect';

describe('HolidayRegionSelect', () => {
  it.each([
    ['texas', ['US', 'GB'], ['GB', 'US-TX']],
    ['us', ['US-CA'], ['US-CA', 'US']],
    ['united states', ['US-CA'], ['US-CA', 'US']],
    ['texas', ['US-CA', 'US'], ['US-CA', 'US', 'US-TX']],
  ])(
    'selecting "%s" with %j selected gives %j',
    async (search, value, expected) => {
      const onChange = vi.fn();
      render(<HolidayRegionSelect value={value} onChange={onChange} />, {
        wrapper: TestProviders,
      });
      await userEvent.type(
        screen.getByLabelText('Bank holiday regions'),
        `${search}{Enter}`,
      );
      await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(expected));
    },
  );
});
