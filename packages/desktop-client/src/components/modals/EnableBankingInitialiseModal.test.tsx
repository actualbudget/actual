import { send } from '@actual-app/core/platform/client/connection';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { TestProviders } from '#mocks';

import { EnableBankingInitialiseModal } from './EnableBankingInitialiseModal';

vi.mock('#auth/AuthProvider', () => ({
  useAuth: () => ({ hasPermission: () => true }),
}));

vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: vi.fn(),
  listen: vi.fn(),
  unlisten: vi.fn(),
}));

it('stays open and shows the reason when the server rejects the credentials', async () => {
  vi.mocked(send).mockResolvedValueOnce({
    error_code: 'CONFIGURATION_FAILED',
    error_type: 'Application does not exist',
  });
  const onSuccess = vi.fn();
  render(
    <TestProviders>
      <EnableBankingInitialiseModal onSuccess={onSuccess} />
    </TestProviders>,
  );

  await userEvent.type(
    screen.getByLabelText('Application ID:'),
    'unknown-application',
  );
  await userEvent.upload(
    screen.getByLabelText('Secret Key (.pem file):'),
    new File(['key'], 'key.pem'),
  );
  await screen.findByText('key.pem');
  await userEvent.click(
    screen.getByRole('button', { name: 'Save and continue' }),
  );

  expect(
    await screen.findByText('Application does not exist'),
  ).toBeInTheDocument();
  expect(onSuccess).not.toHaveBeenCalled();
});
