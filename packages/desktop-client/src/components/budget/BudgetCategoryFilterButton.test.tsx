import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { usePrivacyMode } from '#hooks/usePrivacyMode';
import { TestProviders } from '#mocks';

import { BudgetCategoryFilterButton } from './BudgetCategoryFilterButton';
import type { BudgetCategoryFilter } from './categoryFilter';

vi.mock('#hooks/usePrivacyMode', () => ({
  usePrivacyMode: vi.fn(() => false),
}));

afterEach(() => {
  vi.mocked(usePrivacyMode).mockReturnValue(false);
});

const allFilters: BudgetCategoryFilter[] = [
  'all',
  'underbudgeted',
  'overbudgeted',
  'available',
  'overspent',
];

function renderButton({
  value = 'all',
  filters = allFilters,
  count = 0,
  counts = null,
  onChange = vi.fn(),
  onMenuOpenChange = vi.fn(),
}: {
  value?: BudgetCategoryFilter;
  filters?: BudgetCategoryFilter[];
  count?: number;
  counts?: Partial<Record<BudgetCategoryFilter, number>> | null;
  onChange?: (value: BudgetCategoryFilter) => void;
  onMenuOpenChange?: (isOpen: boolean) => void;
} = {}) {
  render(
    <TestProviders>
      <BudgetCategoryFilterButton
        value={value}
        filters={filters}
        count={count}
        counts={counts}
        onChange={onChange}
        onMenuOpenChange={onMenuOpenChange}
      />
    </TestProviders>,
  );
  return { onChange, onMenuOpenChange };
}

async function openMenu() {
  await userEvent.click(screen.getByTestId('budget-category-filter'));
  return screen.getByRole('dialog');
}

describe('BudgetCategoryFilterButton', () => {
  it('shows no count while every category is shown', () => {
    renderButton({ count: 20 });

    const button = screen.getByTestId('budget-category-filter');
    expect(button).toHaveAccessibleName('Filter categories');
    expect(button).not.toHaveTextContent('20');
  });

  it('names the active filter and shows how many categories match', () => {
    renderButton({ value: 'available', count: 9 });

    const button = screen.getByTestId('budget-category-filter');
    expect(button).toHaveAccessibleName(
      'Filter categories: Available, 9 shown',
    );
    expect(button).toHaveTextContent('9');
  });

  it('lists the offered filters in order', async () => {
    renderButton();

    const menu = await openMenu();
    // The popover adds unlabeled dismiss buttons around the menu
    const options = within(menu)
      .getAllByRole('button')
      .map(option => option.textContent)
      .filter(Boolean);
    expect(options).toEqual([
      'All',
      'Underbudgeted',
      'Overbudgeted',
      'Available',
      'Overspent',
    ]);
  });

  it('shows how many categories each filter matches', async () => {
    renderButton({
      filters: ['all', 'available', 'overspent'],
      counts: { all: 20, available: 7, overspent: 0 },
    });

    const menu = await openMenu();
    expect(
      within(menu)
        .getAllByRole('button')
        .map(option => option.textContent)
        .filter(Boolean),
    ).toEqual(['All (20)', 'Available (7)', 'Overspent (0)']);
  });

  it('hides the counts in privacy mode', async () => {
    vi.mocked(usePrivacyMode).mockReturnValue(true);
    renderButton({
      filters: ['all', 'available', 'overspent'],
      counts: { all: 20, available: 7, overspent: 0 },
    });

    const menu = await openMenu();
    expect(
      within(menu)
        .getAllByRole('button')
        .map(option => option.textContent)
        .filter(Boolean),
    ).toEqual(['All', 'Available', 'Overspent']);
  });

  it('tells its owner when the menu opens and closes', async () => {
    const { onMenuOpenChange } = renderButton();

    await openMenu();
    expect(onMenuOpenChange).toHaveBeenLastCalledWith(true);

    await userEvent.keyboard('{Escape}');
    expect(onMenuOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('leaves out filters that are not offered', async () => {
    renderButton({ filters: ['all', 'available'] });

    const menu = await openMenu();
    expect(within(menu).queryByText('Underbudgeted')).toBeNull();
    expect(within(menu).queryByText('Overbudgeted')).toBeNull();
    expect(within(menu).getByText('Available')).toBeVisible();
  });

  it('reports the chosen filter and closes the menu', async () => {
    const { onChange } = renderButton();

    const menu = await openMenu();
    await userEvent.click(
      within(menu).getByRole('button', { name: 'Underbudgeted' }),
    );

    expect(onChange).toHaveBeenCalledWith('underbudgeted');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
