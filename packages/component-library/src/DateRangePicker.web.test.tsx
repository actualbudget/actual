import { fireEvent, render, screen } from '@testing-library/react';

import type { DateRangePickerLabels } from './date-range-picker/util';
import { DateRangePicker } from './DateRangePicker';

const labels: DateRangePickerLabels = {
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

// In December, "1 year" and "Year to date" cover the same months.
const decemberPresets = [
  {
    key: '1-year',
    label: '1 year',
    getRange: (): [string, string] => ['2026-01', '2026-12'],
    onSelect: vi.fn(),
  },
  {
    key: 'year-to-date',
    label: 'Year to date',
    getRange: (): [string, string] => ['2026-01', '2026-12'],
    onSelect: vi.fn(),
  },
];

const defaultProps = {
  start: '2026-01',
  end: '2026-12',
  minDate: '2020-01',
  maxDate: '2026-12',
  locale: 'en-US',
  labels,
  onChangeDates: vi.fn(),
};

function openPicker(
  props: Partial<typeof defaultProps> & {
    presets?: typeof decemberPresets;
    activePresetKey?: string | null;
  },
) {
  render(<DateRangePicker {...defaultProps} {...props} />);
  fireEvent.click(screen.getByTestId('date-range-picker-trigger'));
}

function pressed(name: string): string | null {
  return screen.getByRole('button', { name }).getAttribute('aria-pressed');
}

describe('DateRangePicker presets', () => {
  it('highlights only the preset named by activePresetKey when two presets cover the same range', () => {
    openPicker({ presets: decemberPresets, activePresetKey: 'year-to-date' });

    expect(pressed('Year to date')).toBe('true');
    expect(pressed('1 year')).toBe('false');
  });

  it('highlights only the preset clicked while the picker is open', () => {
    openPicker({ presets: decemberPresets });

    // Without a caller key, both coincide before any click (legacy behavior).
    expect(pressed('1 year')).toBe('true');
    expect(pressed('Year to date')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: '1 year' }));

    expect(pressed('1 year')).toBe('true');
    expect(pressed('Year to date')).toBe('false');
  });

  it('highlights no preset when activePresetKey is null', () => {
    openPicker({ presets: decemberPresets, activePresetKey: null });

    expect(pressed('1 year')).toBe('false');
    expect(pressed('Year to date')).toBe('false');
  });
});
