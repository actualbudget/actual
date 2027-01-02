import { ForceNarrowLayoutContext } from '@actual-app/components/hooks/useResponsive';
import { initServer } from '@actual-app/core/platform/client/connection';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TestProviders } from '#mocks';

import { InstallmentsModal } from './InstallmentsModal';

vi.mock(
  '@actual-app/core/platform/client/connection',
  () => import('#mocks/connection'),
);

async function submitInstallments({ mobile = false } = {}) {
  const user = userEvent.setup();
  let succeed!: () => void;
  let fail!: (error: Error) => void;
  const pending = new Promise<void>((resolve, reject) => {
    succeed = resolve;
    fail = reject;
  });
  const create = vi.fn(() => pending);
  initServer({
    'payees-get': async () => [],
    'schedule/create-installments': create,
  });
  const onSuccess = vi.fn();
  render(
    <TestProviders>
      <ForceNarrowLayoutContext value={mobile}>
        <InstallmentsModal
          transaction={{
            id: 'draft',
            account: 'card',
            date: '2024-01-15',
            amount: -9000,
          }}
          onSuccess={onSuccess}
        />
      </ForceNarrowLayoutContext>
    </TestProviders>,
  );
  await user.click(screen.getByRole('button', { name: 'Create installments' }));
  expect(create).toHaveBeenCalledTimes(1);
  return { user, succeed, fail, onSuccess };
}

it('keeps the dialog open during submission and closes it on success', async () => {
  const { user, succeed, onSuccess } = await submitInstallments();
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  const dialog = screen.getByRole('dialog');
  act(() => dialog.focus());
  await user.keyboard('{Escape}');
  expect(dialog).toBeInTheDocument();
  await user.click(screen.getByTestId('installments-modal'));
  expect(dialog).toBeInTheDocument();
  expect(onSuccess).not.toHaveBeenCalled();

  await act(async () => succeed());
  expect(onSuccess).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('prevents swiping away the sheet until a failed save finishes', async () => {
  const { fail, onSuccess } = await submitInstallments({ mobile: true });
  const dialog = screen.getByRole('dialog');
  function swipeDown() {
    fireEvent.touchStart(dialog, { touches: [{ clientY: 20 }] });
    fireEvent.touchMove(dialog, { touches: [{ clientY: 140 }] });
    fireEvent.touchEnd(dialog, { touches: [] });
  }
  swipeDown();
  expect(dialog).toBeInTheDocument();

  await act(async () => fail(new Error('Save failed')));
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Create installments' }),
  ).toBeEnabled();
  swipeDown();
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(onSuccess).not.toHaveBeenCalled();
});
