import { fireEvent, render, screen } from '@testing-library/react';

import { RangeSelector } from './RangeSelector';

const defaultProps = {
  min: '2020-01',
  max: '2030-12',
  locale: 'en-US',
  labels: { previous: 'Previous', next: 'Next' },
  onChange: vi.fn(),
};

describe('RangeSelector', () => {
  it('jumps the shown year to a range set from outside it', () => {
    const { rerender } = render(
      <RangeSelector {...defaultProps} start="2025-01" end="2025-06" />,
    );
    expect(screen.getByText('2025')).toBeTruthy();

    // e.g. a quick-select preset picks a range in another year
    rerender(<RangeSelector {...defaultProps} start="2026-05" end="2026-07" />);
    expect(screen.getByText('2026')).toBeTruthy();
  });

  it('keeps the shown year when it already touches the new range', () => {
    const { rerender } = render(
      <RangeSelector {...defaultProps} start="2025-01" end="2025-06" />,
    );
    rerender(<RangeSelector {...defaultProps} start="2024-05" end="2025-03" />);
    expect(screen.getByText('2025')).toBeTruthy();
  });

  it('drops a half-finished pick when the range is set from outside', () => {
    const onChange = vi.fn();
    const props = { ...defaultProps, onChange };
    const { rerender } = render(
      <RangeSelector {...props} start="2026-08" end="2026-11" />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'November 2026' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-11', '2026-11');
    rerender(<RangeSelector {...props} start="2026-11" end="2026-11" />);

    // e.g. a quick-select preset picks a range before the second click
    rerender(<RangeSelector {...props} start="2026-12" end="2027-12" />);
    fireEvent.click(screen.getByRole('button', { name: 'October 2026' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-10', '2026-10');
  });

  it('completes a range with the second click', () => {
    const onChange = vi.fn();
    const props = { ...defaultProps, onChange };
    const { rerender } = render(
      <RangeSelector {...props} start="2026-08" end="2026-11" />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'November 2026' }));
    rerender(<RangeSelector {...props} start="2026-11" end="2026-11" />);
    fireEvent.click(screen.getByRole('button', { name: 'September 2026' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-09', '2026-11');
  });
});
