import { render, screen } from '@testing-library/react';

import { TestProviders } from '#mocks';

import { ScheduledTransactionMenuModal } from './ScheduledTransactionMenuModal';

vi.mock('#hooks/useSchedules', () => ({
  useSchedules: () => ({
    isLoading: false,
    schedules: [
      { id: 'gym', name: 'Gym', next_date: '2017-01-01', _conditions: [] },
    ],
  }),
}));

describe('ScheduledTransactionMenuModal', () => {
  it.each([
    ['the selected occurrence', 'preview/gym/2017-01-08', 'January 08, 2017'],
    ['next_date without an occurrence date', 'preview/gym', 'January 01, 2017'],
  ])('shows the date of %s', (_, transactionId, expected) => {
    render(
      <TestProviders>
        <ScheduledTransactionMenuModal
          transactionId={transactionId}
          onPost={vi.fn()}
          onSkip={vi.fn()}
          onComplete={vi.fn()}
        />
      </TestProviders>,
    );

    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});
