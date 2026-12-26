import { initServer } from '@actual-app/core/platform/client/connection';
import type { CategoryEntity } from '@actual-app/core/types/models';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { SheetNameProvider } from '#hooks/useSheetName';
import {
  configureTestAppStore,
  createTestQueryClient,
  TestProviders,
} from '#mocks';
import { mergeSyncedPrefs } from '#prefs/prefsSlice';

import { EnvelopeBudgetMenuModal } from './EnvelopeBudgetMenuModal';
import { TrackingBudgetMenuModal } from './TrackingBudgetMenuModal';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);
vi.mock('@actual-app/components/hooks/useResponsive', () => ({
  useResponsive: () => ({ isNarrowWidth: true }),
}));

let isSnoozed = false;

vi.mock('#hooks/useSheetValue', () => ({
  useSheetValue: (binding: string | { name: string }) => {
    const name = typeof binding === 'string' ? binding : binding.name;
    return name === 'snoozed-groceries' ? isSnoozed : null;
  },
}));

const category: CategoryEntity = {
  id: 'groceries',
  name: 'Groceries',
  group: 'usual',
  is_income: false,
};
const goalDef = JSON.stringify([{ type: 'simple', monthly: 100 }]);

async function renderMenu(
  Modal: typeof EnvelopeBudgetMenuModal | typeof TrackingBudgetMenuModal,
  shownCategory: CategoryEntity,
) {
  const onSnooze = vi.fn<(flag: boolean) => void>();
  const client = createTestQueryClient();
  const store = configureTestAppStore({ queryClient: client });
  store.dispatch(mergeSyncedPrefs({ 'flags.goalTemplatesEnabled': 'true' }));
  initServer({
    'get-categories': async () => ({ grouped: [], list: [shownCategory] }),
    query: async () => ({ data: [], dependencies: [] }),
  });
  render(
    <TestProviders queryClient={client} store={store}>
      <SheetNameProvider name="budget202401">
        <Modal
          categoryId={category.id}
          month="2024-01"
          onUpdateBudget={vi.fn()}
          onCopyLastMonthAverage={vi.fn()}
          onSetMonthsAverage={vi.fn()}
          onApplyBudgetTemplate={vi.fn()}
          onCopyUntilYearEnd={vi.fn()}
          onEditNotes={vi.fn()}
          onSnooze={onSnooze}
        />
      </SheetNameProvider>
    </TestProviders>,
  );
  await screen.findByRole('button', { name: "Copy last month's budget" });
  return { onSnooze };
}

describe.each([
  ['envelope', EnvelopeBudgetMenuModal],
  ['tracking', TrackingBudgetMenuModal],
] as const)('snoozing from the %s budget menu', (_, Modal) => {
  it('snoozes a category with automations', async () => {
    isSnoozed = false;
    const { onSnooze } = await renderMenu(Modal, {
      ...category,
      goal_def: goalDef,
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Snooze for this month' }),
    );
    expect(onSnooze).toHaveBeenCalledWith(true);
  });

  it('only offers to resume while snoozed', async () => {
    isSnoozed = true;
    const { onSnooze } = await renderMenu(Modal, {
      ...category,
      goal_def: goalDef,
    });
    expect(
      screen.queryByRole('button', { name: 'Overwrite with template' }),
    ).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Resume automations' }),
    );
    expect(onSnooze).toHaveBeenCalledWith(false);
  });

  it('is not offered without automations', async () => {
    isSnoozed = false;
    await renderMenu(Modal, category);
    expect(
      screen.queryByRole('button', { name: 'Snooze for this month' }),
    ).toBeNull();
  });
});
