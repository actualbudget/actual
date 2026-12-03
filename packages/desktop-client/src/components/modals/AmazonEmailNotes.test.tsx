import type { ReactNode } from 'react';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { AmazonEmailNotes } from './AmazonEmailNotes';

const mocks = vi.hoisted(() => ({
  send: vi.fn().mockResolvedValue({ status: 'applied' }),
}));
vi.mock('@actual-app/core/platform/client/connection', () => ({
  send: mocks.send,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (value: string) => value }),
  Trans: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#hooks/useMetadataPref', () => ({
  useMetadataPref: () => ['budget'],
}));
vi.mock('#hooks/useFormat', () => ({
  useFormat: () => ({ currency: { code: 'USD' } }),
}));

test('starts without a selected transaction or purchase details', () => {
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  expect(screen.getByLabelText('Amazon emails')).toBeInTheDocument();
  expect(screen.queryByText('Attach purchase details')).not.toBeInTheDocument();
});

test('previews existing and added notes and requires acknowledgment before attaching an amountless email', async () => {
  const user = userEvent.setup();
  const onApplied = vi.fn();
  render(
    <AmazonEmailNotes
      transactions={[
        {
          id: 'tx',
          account: 'checking',
          amount: -1234,
          date: '2026-11-10',
          notes: 'Existing user note',
          payee_name: 'Amazon',
        },
      ]}
      accountId="checking"
      onApplied={onApplied}
    />,
  );
  const file = new File(['email'], 'delivery.eml', { type: 'message/rfc822' });
  Object.defineProperty(file, 'text', {
    value: async () =>
      'From: order-update@amazon.com\nDate: Tue, 10 Nov 2026 10:00:00 -0600\nSubject: Delivered 1 item: Safety Equipment\n\nOrder: 000-0000000-0000001',
  });
  await user.upload(screen.getByLabelText('Amazon emails'), file);
  expect(await screen.findByText('Amount unknown')).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Choose a transaction'), 'tx');
  expect(screen.getByText('Existing user note')).toBeInTheDocument();
  expect(
    screen.getByText(/Summary: Delivered 1 item: Safety Equipment/),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Attach purchase details' }),
  ).toBeDisabled();
  await user.click(
    screen.getByLabelText('I understand the amount or currency is unknown.'),
  );
  await user.click(
    screen.getByRole('button', { name: 'Attach purchase details' }),
  );
  expect(await screen.findByLabelText('Amazon emails')).toBeInTheDocument();
  expect(onApplied).toHaveBeenCalledOnce();
  expect(screen.queryByText('Amount unknown')).not.toBeInTheDocument();
});
