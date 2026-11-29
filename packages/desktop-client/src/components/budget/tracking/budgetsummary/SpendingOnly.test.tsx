import { render, screen } from '@testing-library/react';

import { createTestAppStore, TestProviders } from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { ExpenseTotal } from './ExpenseTotal';
import { IncomeTotal } from './IncomeTotal';
import { Saved } from './Saved';

const sheetValues: Record<string, number> = {
  'total-income': 420000,
  'total-budget-income': 500000,
  'total-spent': -350000,
  'total-budgeted': 300000,
  // Budgeted income minus budgeted expenses
  'total-saved': 200000,
  // Actual income minus actual expenses
  'real-saved': 70000,
};

vi.mock('#hooks/useSheetValue', () => ({
  useSheetValue: (binding: string | { name: string }) =>
    sheetValues[typeof binding === 'string' ? binding : binding.name] ?? null,
}));

function renderSummary({
  budgetType,
  spendingOnly,
  projected,
}: {
  budgetType: 'envelope' | 'tracking';
  spendingOnly?: boolean;
  projected: boolean;
}) {
  const store = createTestAppStore();
  store.dispatch(
    mergeSyncedPrefs({
      budgetType,
      ...(spendingOnly !== undefined && {
        trackingSpendingOnly: String(spendingOnly),
      }),
    }),
  );

  return render(
    <TestProviders store={store}>
      <IncomeTotal />
      <ExpenseTotal />
      <Saved projected={projected} />
    </TestProviders>,
  );
}

describe('tracking budget summary', () => {
  it('compares actual amounts with budgeted ones by default', () => {
    renderSummary({ budgetType: 'tracking', projected: true });

    expect(screen.getByText('5,000.00')).toBeInTheDocument();
    expect(screen.getByText('3,000.00')).toBeInTheDocument();
    expect(screen.getByText('Projected savings:')).toBeInTheDocument();
    expect(screen.getByText('2,000.00')).toBeInTheDocument();
  });

  it('shows only actual amounts and real savings in spending-only mode', () => {
    renderSummary({
      budgetType: 'tracking',
      spendingOnly: true,
      projected: true,
    });

    expect(screen.getByText('4,200.00')).toBeInTheDocument();
    expect(screen.getByText('-3,500.00')).toBeInTheDocument();
    expect(screen.queryByText('5,000.00')).not.toBeInTheDocument();
    expect(screen.queryByText('3,000.00')).not.toBeInTheDocument();
    expect(screen.queryByText(/of/)).not.toBeInTheDocument();

    expect(screen.queryByText('Projected savings:')).not.toBeInTheDocument();
    expect(screen.getByText('Saved:')).toBeInTheDocument();
    expect(screen.getByText('700.00')).toBeInTheDocument();
  });

  it('ignores the spending-only setting outside the tracking budget', () => {
    renderSummary({
      budgetType: 'envelope',
      spendingOnly: true,
      projected: true,
    });

    expect(screen.getByText('5,000.00')).toBeInTheDocument();
    expect(screen.getByText('Projected savings:')).toBeInTheDocument();
  });
});
