import { fireEvent, render, screen } from '@testing-library/react';

import { DateRangePicker } from './DateRangePicker';

const labels = {
  selectBy: 'Select by',
  quickSelect: 'Quick select',
  month: 'Month',
  day: 'Day',
  previous: 'Previous',
  next: 'Next',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  year: 'Year',
  dateRange: 'Date range',
};

describe('DateRangePicker', () => {
  function openPicker(onChangeDates: (start: string, end: string) => void) {
    render(
      <DateRangePicker
        start="2025-01"
        end="2025-12-29"
        minDate="2024-01"
        maxDate="2026-12"
        locale="en-US"
        labels={labels}
        onChangeDates={onChangeDates}
      />,
    );
    fireEvent.click(screen.getByTestId('date-range-picker-trigger'));
  }

  function closePicker() {
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  }

  it('keeps an end day when a month picker closes without edits', () => {
    const onChangeDates = vi.fn();
    openPicker(onChangeDates);
    closePicker();
    expect(onChangeDates).not.toHaveBeenCalled();
  });

  it('commits the months picked in a month picker', () => {
    const onChangeDates = vi.fn();
    openPicker(onChangeDates);
    fireEvent.click(screen.getByRole('button', { name: /^Feb/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Dec/ }));
    closePicker();
    expect(onChangeDates).toHaveBeenCalledExactlyOnceWith('2025-02', '2025-12');
  });
});
