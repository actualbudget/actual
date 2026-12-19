import { render, screen } from '@testing-library/react';

import { TestProviders } from '#mocks';

import { ScheduledTransactionMenuModal } from './ScheduledTransactionMenuModal';

const weekly = {
  start: '2017-01-01',
  frequency: 'weekly',
  patterns: [],
};

let postedDates: string[];

vi.mock('#hooks/useSchedules', () => ({
  useSchedules: () => ({
    isLoading: false,
    schedules: [
      {
        id: 'gym',
        name: 'Gym',
        next_date: '2017-01-01',
        _conditions: [{ op: 'is', field: 'date', value: weekly }],
      },
    ],
    statuses: new Map(),
  }),
}));

vi.mock('#hooks/useQuery', () => ({
  useQuery: () => ({
    isLoading: false,
    data: postedDates.map(date => ({ schedule: 'gym', date })),
  }),
}));

describe('ScheduledTransactionMenuModal', () => {
  // Posting pays the first unpaid date, not the date of the tapped row.
  it.each([
    ['next_date when it is not paid', [], 'January 01, 2017'],
    ['the date after a paid next_date', ['2017-01-01'], 'January 08, 2017'],
    [
      'the first unpaid date after several paid dates',
      ['2017-01-01', '2017-01-08'],
      'January 15, 2017',
    ],
  ])('shows %s', (_, dates, expected) => {
    postedDates = dates;
    render(
      <TestProviders>
        <ScheduledTransactionMenuModal
          transactionId="preview/gym/2017-01-22"
          onPost={vi.fn()}
          onSkip={vi.fn()}
          onComplete={vi.fn()}
        />
      </TestProviders>,
    );

    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});
