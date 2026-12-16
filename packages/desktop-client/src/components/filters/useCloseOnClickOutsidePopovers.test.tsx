import { useRef, useState } from 'react';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useCloseOnClickOutsidePopovers } from './useCloseOnClickOutsidePopovers';

function Harness() {
  const [isOpen, setIsOpen] = useState(true);
  const triggerRef = useRef<HTMLDivElement>(null);
  useCloseOnClickOutsidePopovers(isOpen, () => setIsOpen(false), triggerRef);

  return (
    <div>
      <div ref={triggerRef}>
        <button type="button">Filters</button>
      </div>
      {isOpen && (
        <div data-popover data-testid="filter-popover">
          <span>Filter editor</span>
        </div>
      )}
      <div data-popover data-testid="select-popover">
        <button type="button">Select option</button>
      </div>
      <div data-testid="category-autocomplete-modal">
        <button type="button">Autocomplete option</button>
      </div>
      <div className="pika-single">
        <button type="button">Date option</button>
      </div>
      <button type="button">Outside</button>
    </div>
  );
}

describe('useCloseOnClickOutsidePopovers', () => {
  it('closes when clicking outside every popover', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Outside' }));

    expect(screen.queryByTestId('filter-popover')).not.toBeInTheDocument();
  });

  it('stays open when clicking a nested select popover', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Select option' }));

    expect(screen.getByTestId('filter-popover')).toBeInTheDocument();
  });

  it('stays open when clicking an autocomplete list', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(
      screen.getByRole('button', { name: 'Autocomplete option' }),
    );

    expect(screen.getByTestId('filter-popover')).toBeInTheDocument();
  });

  it('stays open when clicking a datepicker', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Date option' }));

    expect(screen.getByTestId('filter-popover')).toBeInTheDocument();
  });

  it('stays open when clicking the trigger', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Filters' }));

    expect(screen.getByTestId('filter-popover')).toBeInTheDocument();
  });
});
