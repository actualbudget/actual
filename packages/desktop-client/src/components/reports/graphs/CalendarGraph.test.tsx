import React from 'react';

import { render, screen } from '@testing-library/react';
import { es } from 'date-fns/locale';
import { expect, it, vi } from 'vitest';

import { TestProviders } from '#mocks';

import { CalendarGraph } from './CalendarGraph';

vi.mock('#hooks/useLocale', () => ({ useLocale: () => es }));

it('shows weekday and day names in the selected language', () => {
  render(
    <TestProviders>
      <CalendarGraph
        data={[
          {
            date: new Date(2026, 11, 29),
            incomeValue: 0,
            expenseValue: 0,
            incomeSize: 0,
            expenseSize: 0,
          },
        ]}
        start={new Date(2026, 11, 1)}
        onDayClick={vi.fn()}
      />
    </TestProviders>,
  );

  expect(screen.getAllByText(/^[a-z]$/).map(el => el.textContent)).toEqual([
    'd',
    'l',
    'm',
    'm',
    'j',
    'v',
    's',
  ]);
  expect(
    screen.getByRole('button', { name: '29 de diciembre de 2026' }),
  ).toBeInTheDocument();
});
