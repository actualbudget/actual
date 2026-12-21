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
    presets?: Array<{
      key: string;
      label: string;
      getRange: () => [string, string];
      onSelect: () => void;
    }>;
    activePresetKey?: string | null;
    granularities?: Array<'month' | 'day'>;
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

  it('highlights the uniquely matching preset after a manual edit, not the committed key', () => {
    const presets = [
      ...decemberPresets,
      {
        key: '6-months',
        label: '6 months',
        getRange: (): [string, string] => ['2026-07', '2026-12'],
        onSelect: vi.fn(),
      },
    ];
    openPicker({ presets, activePresetKey: '1-year' });
    expect(pressed('1 year')).toBe('true');

    // Manually pick July-December 2026.
    fireEvent.click(screen.getByRole('button', { name: 'July 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'December 2026' }));

    expect(pressed('6 months')).toBe('true');
    expect(pressed('1 year')).toBe('false');
    expect(pressed('Year to date')).toBe('false');
  });

  it('highlights no preset after manually picking an ambiguous range', () => {
    openPicker({ presets: decemberPresets, activePresetKey: '1-year' });

    // Manually re-pick January-December 2026, which both presets cover.
    fireEvent.click(screen.getByRole('button', { name: 'January 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'December 2026' }));

    expect(pressed('1 year')).toBe('false');
    expect(pressed('Year to date')).toBe('false');
  });

  it('highlights a day-shaped preset named by activePresetKey on reopen', () => {
    const presets = [
      {
        key: 'from-today-3',
        label: 'Next 3 months',
        getRange: (): [string, string] => ['2026-12-21', '2027-03-20'],
        onSelect: vi.fn(),
      },
      {
        key: 'from-today-6',
        label: 'Next 6 months',
        getRange: (): [string, string] => ['2026-12-21', '2027-06-20'],
        onSelect: vi.fn(),
      },
    ];
    openPicker({
      presets,
      activePresetKey: 'from-today-3',
      granularities: ['month', 'day'],
      start: '2026-12-21',
      end: '2027-03-20',
      maxDate: '2027-12',
    });

    expect(pressed('Next 3 months')).toBe('true');
    expect(pressed('Next 6 months')).toBe('false');
  });

  it('highlights no preset when activePresetKey is null', () => {
    openPicker({ presets: decemberPresets, activePresetKey: null });

    expect(pressed('1 year')).toBe('false');
    expect(pressed('Year to date')).toBe('false');
  });
});
