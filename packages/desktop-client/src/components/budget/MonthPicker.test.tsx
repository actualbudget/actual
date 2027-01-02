import { MemoryRouter } from 'react-router';

import { fireEvent, render, screen } from '@testing-library/react';

import { TestProviders } from '#mocks';

import { MonthPicker } from './MonthPicker';

describe('MonthPicker', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 600, 40),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function renderMonthPicker() {
    const onSelect = vi.fn();
    render(
      <TestProviders>
        <MemoryRouter>
          <MonthPicker
            startMonth="2024-06"
            numDisplayed={2}
            monthBounds={{ start: '2024-01', end: '2024-12' }}
            style={{}}
            onSelect={onSelect}
          />
        </MemoryRouter>
      </TestProviders>,
    );
    return onSelect;
  }

  function getMonthCell(label: string) {
    const cell = screen.getByText(label).parentElement;
    if (!cell) {
      throw new Error(`Missing month cell for ${label}`);
    }
    return cell;
  }

  it('highlights a range starting at the first displayed month and clears it on mouse leave', () => {
    renderMonthPicker();

    const january = getMonthCell('Jan');
    const february = getMonthCell('Feb');
    const march = getMonthCell('Mar');

    expect(january).toHaveStyle({ cursor: 'default' });
    expect(february).toHaveStyle({ cursor: 'default' });

    fireEvent.mouseEnter(january);

    expect(january).toHaveStyle({ cursor: 'pointer' });
    expect(february).toHaveStyle({ cursor: 'pointer' });
    expect(march).toHaveStyle({ cursor: 'default' });

    fireEvent.mouseLeave(january);

    expect(january).toHaveStyle({ cursor: 'default' });
    expect(february).toHaveStyle({ cursor: 'default' });
  });

  it('keeps the selected months and the selected month callback unchanged', () => {
    const onSelect = renderMonthPicker();

    const selected = screen.getAllByTestId('selected-budget-month');
    expect(selected.map(month => month.getAttribute('data-month'))).toEqual([
      '2024-06',
      '2024-07',
    ]);

    fireEvent.click(getMonthCell('Jan'));

    expect(onSelect).toHaveBeenCalledWith('2024-01');
  });
});
