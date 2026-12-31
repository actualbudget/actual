import type { CategoryEntity } from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';

import { SheetNameProvider } from '#hooks/useSheetName';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';
import { envelopeBudget } from '#spreadsheet/bindings';

import { BalanceCell } from './BalanceCell';
import { BudgetCell } from './BudgetCell';
import { BudgetNotesProvider } from './BudgetNotesProvider';
import { SpentCell } from './SpentCell';

const sheetValues: Record<string, number> = {
  'budget-groceries': 40000,
  'sum-amount-groceries': -12345,
  'leftover-groceries': 27655,
};

vi.mock('#hooks/useSheetValue', () => ({
  useSheetValue: (binding: string | { name: string }) =>
    sheetValues[typeof binding === 'string' ? binding : binding.name] ?? null,
}));
vi.mock('#hooks/useCategoryScheduleGoalTemplateIndicator', () => ({
  useCategoryScheduleGoalTemplateIndicator: () => ({
    schedule: null,
    scheduleStatus: null,
    isScheduleRecurring: false,
  }),
}));

const category: CategoryEntity = {
  id: 'groceries',
  name: 'Groceries',
  group: 'usual',
  is_income: false,
};

function renderCells({ isPrivacyEnabled = false } = {}) {
  const client = createTestQueryClient();
  const store = configureTestAppStore({ queryClient: client });
  store.dispatch(
    mergeSyncedPrefs({ isPrivacyEnabled: String(isPrivacyEnabled) }),
  );
  render(
    <TestProviders queryClient={client} store={store}>
      <SheetNameProvider name="budget202401">
        <BudgetNotesProvider categoryGroups={[]} month="2024-01">
          <BudgetCell
            binding={envelopeBudget.catBudgeted(category.id)}
            type="financial"
            category={category}
            month="2024-01"
            onBudgetAction={vi.fn()}
          />
        </BudgetNotesProvider>
        <SpentCell
          binding={envelopeBudget.catSumAmount(category.id)}
          category={category}
          month="2024-01"
        />
        <BalanceCell
          binding={envelopeBudget.catBalance(category.id)}
          category={category}
          aria-label="Open balance menu for Groceries category"
        />
      </SheetNameProvider>
    </TestProviders>,
  );
  return screen
    .getAllByRole('button')
    .map(button => button.getAttribute('aria-label'));
}

describe('mobile category amounts', () => {
  it('announce the amount before the action', () => {
    expect(renderCells()).toEqual([
      'Budgeted 400.00, open budget menu for Groceries category',
      'Spent -123.45, show transactions for Groceries category',
      'Balance 276.55, Open balance menu for Groceries category',
    ]);
  });

  it('leave the amount out in privacy mode', () => {
    expect(renderCells({ isPrivacyEnabled: true })).toEqual([
      'Open budget menu for Groceries category',
      'Show transactions for Groceries category',
      'Open balance menu for Groceries category',
    ]);
  });
});
