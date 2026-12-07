import type { ReactNode } from 'react';

import { parseAmazonEmailPurchase } from '@actual-app/core/shared/finance/amazon-email-purchases';
import { createAmazonPurchaseNote } from '@actual-app/core/shared/finance/amazon-purchase-notes';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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
  useTranslation: () => ({
    t: (value: string, variables?: Record<string, string | number>) =>
      value.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
        String(variables?.[key] ?? match),
      ),
  }),
  Trans: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#hooks/useMetadataPref', () => ({
  useMetadataPref: () => ['budget'],
}));
vi.mock('#hooks/useFormat', () => ({
  useFormat: () => ({ currency: { code: 'USD' } }),
}));

async function reviewOrderHistoryCsv(
  user: ReturnType<typeof userEvent.setup>,
  file: File,
) {
  await user.upload(screen.getByLabelText('Amazon CSV exports'), file);
  await user.click(
    screen.getByRole('checkbox', { name: 'This export has no refund CSV' }),
  );
  await user.click(screen.getByRole('button', { name: 'Upload and review' }));
}

test('starts without a selected transaction or purchase details', () => {
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  expect(screen.getByLabelText('Amazon emails')).toBeInTheDocument();
  expect(screen.queryByText('Attach purchase details')).not.toBeInTheDocument();
});

test('does not let the email chooser bypass staging for CSV files', async () => {
  const user = userEvent.setup({ applyAccept: false });
  const file = new File(['x'], 'Order History.csv');
  const read = vi.fn();
  Object.defineProperty(file, 'text', { value: read });
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  await user.upload(screen.getByLabelText('Amazon emails'), file);
  expect(screen.getByRole('alert')).toHaveTextContent('Use Amazon CSV exports');
  expect(read).not.toHaveBeenCalled();
});

test('counts a reconciled charge as competing evidence without offering it as a target', async () => {
  const user = userEvent.setup();
  const file = new File(['x'], 'Order History.csv');
  Object.defineProperty(file, 'text', {
    value: async () =>
      'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status,Ship Date,Total Amount\n' +
      '123-1234567-1234567,2025-01-02,USD,Test pencils,1,Closed,Shipped,2025-01-04,11.75',
  });
  render(
    <AmazonEmailNotes
      accountId="a"
      transactions={[
        {
          id: 'competing-reconciled',
          account: 'a',
          amount: -1175,
          date: '2025-01-04',
          payee_name: 'Amazon',
          reconciled: true,
        },
        {
          id: 'writable',
          account: 'a',
          amount: -1175,
          date: '2025-01-04',
          payee_name: 'Amazon',
        },
      ]}
      onApplied={vi.fn()}
    />,
  );
  await reviewOrderHistoryCsv(user, file);
  const selector = await screen.findByRole('combobox');
  expect(selector).toHaveValue('');
  expect(within(selector).getAllByRole('option')).toHaveLength(2);
});

test('does not review an aggregate charge when the ledger also matches separate shipments', async () => {
  const user = userEvent.setup();
  const file = new File(['x'], 'Order History.csv');
  Object.defineProperty(file, 'text', {
    value: async () =>
      'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status,Ship Date,Total Amount,Payment Method Type\n' +
      '123-1234567-1234567,2025-01-02,USD,Pencils,1,Closed,Shipped,2025-01-03,20.00,Visa - 0001\n' +
      '123-1234567-1234567,2025-01-02,USD,Paper,1,Closed,Shipped,2025-01-07,30.00,Visa - 0001',
  });
  render(
    <AmazonEmailNotes
      accountId="a"
      transactions={[
        {
          id: 'first-shipment',
          account: 'a',
          amount: -2000,
          date: '2025-01-03',
          payee_name: 'Amazon',
        },
        {
          id: 'second-shipment',
          account: 'a',
          amount: -3000,
          date: '2025-01-07',
          payee_name: 'Amazon',
        },
        {
          id: 'combined',
          account: 'a',
          amount: -5000,
          date: '2025-01-07',
          payee_name: 'Amazon',
        },
      ]}
      onApplied={vi.fn()}
    />,
  );
  await reviewOrderHistoryCsv(user, file);
  expect(await screen.findByRole('combobox')).toHaveValue('');
  expect(
    screen.getByRole('option', { name: /50\.00 USD/ }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Attach selected (0)' }),
  ).toBeDisabled();
});

test('requires refund headers before opening the staged review', async () => {
  const user = userEvent.setup();
  const orderCsv =
    'Order ID,Order Date,Currency,Product Name,Quantity\n123-1234567-1234567,2025-01-02,USD,Test pencils,1';
  const files = [
    new File(['x'], 'Order History.csv'),
    new File(['x'], 'Order History.2.csv'),
  ];
  for (const file of files) {
    Object.defineProperty(file, 'text', { value: async () => orderCsv });
  }
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  await user.upload(screen.getByLabelText('Amazon CSV exports'), files);
  await user.click(screen.getByRole('button', { name: 'Upload and review' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Add a valid Refund Details CSV',
  );
  expect(
    screen.queryByRole('heading', { name: 'Review Amazon CSV matches' }),
  ).not.toBeInTheDocument();
});

test('stages order and refund CSV files from separate selections before reviewing', async () => {
  const user = userEvent.setup();
  const orders = new File(['x'], 'Retail.OrderHistory.1.csv');
  const refunds = new File(['x'], 'Refund Details.csv');
  const readOrders = vi
    .fn()
    .mockResolvedValue(
      'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status\n' +
        '123-1234567-1234567,2025-01-02,USD,Synthetic pencils,1,Closed,Shipped',
    );
  const readRefunds = vi
    .fn()
    .mockResolvedValue(
      'Order ID,Refund Date,Currency,Refund Amount,Payment Status\n' +
        '123-1234567-1234567,2025-01-04,USD,2.50,Completed',
    );
  Object.defineProperty(orders, 'text', { value: readOrders });
  Object.defineProperty(refunds, 'text', { value: readRefunds });

  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  const upload = screen.getByRole('button', { name: 'Upload and review' });
  expect(upload).toBeDisabled();

  await user.upload(screen.getByLabelText('Amazon CSV exports'), orders);
  expect(upload).toBeDisabled();
  await user.upload(screen.getByLabelText('Amazon CSV exports'), refunds);
  expect(upload).toBeEnabled();
  expect(readOrders).not.toHaveBeenCalled();
  expect(readRefunds).not.toHaveBeenCalled();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();

  await user.click(upload);
  expect(
    await screen.findByRole('heading', { name: 'Review Amazon CSV matches' }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/ready for review: retail orders 1, refunds 1/i),
  ).toBeInTheDocument();
  expect(screen.getByText('Synthetic pencils')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Back to files' })).toBeEnabled();
});

test('does not preselect older charges or allow two selections for one debit', async () => {
  const user = userEvent.setup();
  const file = new File(['x'], 'Order History.csv');
  Object.defineProperty(file, 'text', {
    value: async () =>
      'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status,Ship Date,Total Amount\n' +
      '123-1234567-1234567,2025-01-10,USD,Pencils,1,Closed,Shipped,2025-01-10,11.75\n' +
      '123-1234567-1234568,2025-01-10,USD,Paper,1,Closed,Shipped,2025-01-10,18.29',
  });
  render(
    <AmazonEmailNotes
      accountId="a"
      transactions={[
        {
          id: 'too-early',
          account: 'a',
          amount: -1175,
          date: '2025-01-03',
          payee_name: 'Amazon',
        },
        {
          id: 'in-use',
          account: 'a',
          amount: -1829,
          date: '2025-01-11',
          payee_name: 'Amazon',
        },
      ]}
      onApplied={vi.fn()}
    />,
  );
  await reviewOrderHistoryCsv(user, file);
  await screen.findByRole('button', { name: 'Attach selected (1)' });
  const selectors = screen.getAllByRole('combobox');
  expect(selectors[0]).toHaveValue('');
  expect(selectors[1]).toHaveValue('in-use');
  await user.selectOptions(selectors[0], 'in-use');
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Choose a different transaction for each selected purchase.',
  );
  for (const button of screen.getAllByRole('button', {
    name: 'Attach purchase details',
  })) {
    expect(button).toBeDisabled();
  }
});

test('sorts uncertain CSV matches first and applies only checked matches after approval', async () => {
  const user = userEvent.setup();
  const callsBeforeUpload = mocks.send.mock.calls.length;
  const file = new File(['x'], 'Order History.csv');
  Object.defineProperty(file, 'text', {
    value: async () =>
      'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status,Ship Date,Total Amount\n' +
      '123-1234567-1234567,2025-01-02,USD,Pencils,1,Closed,Shipped,2025-01-04,11.75\n' +
      '123-1234567-1234568,2025-01-02,USD,Paper,1,Closed,Shipped,2025-01-04,18.29\n' +
      '123-1234567-1234569,2025-01-02,USD,Uncertain item,1,Closed,Shipped,2025-01-04,22.50',
  });
  const onApplied = vi.fn();
  render(
    <AmazonEmailNotes
      accountId="a"
      transactions={[
        {
          id: 'correct-a',
          account: 'a',
          amount: -1175,
          date: '2025-01-04',
          payee_name: 'Amazon',
        },
        {
          id: 'correct-b',
          account: 'a',
          amount: -1829,
          date: '2025-01-04',
          payee_name: 'Amazon',
        },
        {
          id: 'wrong-card',
          account: 'b',
          amount: -1175,
          date: '2025-01-04',
          payee_name: 'Amazon',
        },
        ...Array.from({ length: 6 }, (_, index) => ({
          id: `alternative-${index}`,
          account: 'a',
          amount: -1000 - index,
          date: '2025-01-04',
          payee_name: 'Amazon',
        })),
      ]}
      onApplied={onApplied}
    />,
  );
  await reviewOrderHistoryCsv(user, file);
  await screen.findByRole('button', {
    name: 'Attach selected (2)',
  });
  const selectors = screen.getAllByRole('combobox');
  expect(selectors[0]).toHaveValue('correct-a');
  expect(selectors[1]).toHaveValue('correct-b');
  expect(within(selectors[0]).getAllByRole('option')).toHaveLength(6);
  await user.click(
    screen.getByRole('checkbox', { name: 'Show uncertain matches first' }),
  );
  expect(screen.getAllByRole('article')[0]).toHaveTextContent('Uncertain item');
  const paper = screen
    .getAllByRole('article')
    .find(element => element.textContent?.includes('Paper'))!;
  const includePaper = within(paper).getByRole('checkbox', {
    name: 'Include in batch',
  });
  expect(includePaper).toBeChecked();
  await user.click(includePaper);
  expect(within(paper).getByRole('combobox')).toHaveValue('correct-b');
  expect(mocks.send).toHaveBeenCalledTimes(callsBeforeUpload);
  await user.click(screen.getByRole('button', { name: 'Attach selected (1)' }));
  await waitFor(() => expect(onApplied).toHaveBeenCalledOnce());
  expect(
    mocks.send.mock.calls
      .slice(callsBeforeUpload)
      .map(([, payload]) => payload.transactionId),
  ).toEqual(['correct-a']);
  expect(screen.getByText('Paper')).toBeInTheDocument();
});

test('previews CSV purchases and displays row errors and uncertain statuses', async () => {
  const user = userEvent.setup();
  const file = new File(['x'], 'Retail.OrderHistory.1.csv');
  Object.defineProperty(file, 'text', {
    value: async () =>
      'Order ID,Order Date,Currency,Product Name,Quantity,Order Status\n123-1234567-1234567,2025-01-02,USD,Synthetic book,1,Pending\ninvalid,2025-01-02,USD,Other,1,Pending',
  });
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  await reviewOrderHistoryCsv(user, file);
  expect(await screen.findByText('Synthetic book')).toBeInTheDocument();
  expect(screen.getByText('Amount unknown')).toBeInTheDocument();
  expect(screen.getAllByText(/status requires manual review/i)).toHaveLength(2);
  expect(
    screen.getByText(/Invalid order ID, date, or currency/i),
  ).toBeInTheDocument();
});

test('requires confirmation before attaching an amountless CSV basket', async () => {
  const user = userEvent.setup();
  const csv =
    'Order ID,Order Date,Currency,Product Name,Quantity\n123-1234567-1234567,2025-01-02,USD,Synthetic book,2';
  const file = new File(['x'], 'Retail.OrderHistory.1.csv');
  Object.defineProperty(file, 'text', { value: async () => csv });
  const onApplied = vi.fn();
  render(
    <AmazonEmailNotes
      transactions={[
        {
          id: 'csv-tx',
          account: 'a',
          amount: -1200,
          date: '2025-01-02',
          payee_name: 'Amazon',
          notes: 'Keep this',
        },
      ]}
      onApplied={onApplied}
    />,
  );
  await reviewOrderHistoryCsv(user, file);
  await screen.findByText('Synthetic book (quantity 2)');
  await user.selectOptions(
    screen.getByLabelText('Choose a transaction'),
    'csv-tx',
  );
  expect(screen.getByText('Keep this')).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Attach purchase details' }),
  ).toBeDisabled();
  await user.click(
    screen.getByLabelText('I understand the amount or currency is unknown.'),
  );
  await user.click(
    screen.getByRole('button', { name: 'Attach purchase details' }),
  );
  await waitFor(() => expect(onApplied).toHaveBeenCalledOnce());
  expect(mocks.send).toHaveBeenCalledWith(
    'finance/amazon/apply-purchase-note',
    expect.objectContaining({
      transactionId: 'csv-tx',
      draft: expect.objectContaining({
        amount: null,
        summary: 'Synthetic book (quantity 2)',
      }),
    }),
  );
});

test('shows CSV skips separately from errors and warnings, even without attachable rows', async () => {
  const user = userEvent.setup();
  const file = new File(['x'], 'Order History.csv');
  Object.defineProperty(file, 'text', {
    value: async () =>
      [
        'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status',
        '123-1234567-1234567,2025-01-02,USD,Cancelled product,1,Cancelled',
        '123-1234567-1234568,2025-01-02,USD,Zero product,0,Closed',
      ].join('\n'),
  });
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  await reviewOrderHistoryCsv(user, file);
  expect(
    await screen.findByText(/ready for review: retail orders 0, refunds 0/i),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/1 cancelled, 1 zero quantity and 0 incomplete refunds/i),
  ).toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'View import issues' }),
  ).not.toBeInTheDocument();
});

test('keeps later CSV purchases reachable without rendering every card at once', async () => {
  const user = userEvent.setup();
  const rows = Array.from(
    { length: 51 },
    (_, index) =>
      `123-1234567-${String(index).padStart(7, '0')},2025-01-02,USD,Product ${index},1,Shipped`,
  );
  const file = new File(['x'], 'parts.csv');
  Object.defineProperty(file, 'text', {
    value: async () =>
      `Order ID,Order Date,Currency,Product Name,Quantity,Order Status\n${rows.join('\n')}`,
  });
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  await reviewOrderHistoryCsv(user, file);
  expect(await screen.findByText('Product 0')).toBeInTheDocument();
  expect(screen.queryByText('Product 50')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByText('Product 50')).toBeInTheDocument();
  expect(screen.queryByText('Product 0')).not.toBeInTheDocument();
});

test('shows partial-batch diagnostics and associates known order issues before page two', async () => {
  const user = userEvent.setup();
  const rows = Array.from(
    { length: 50 },
    (_, index) =>
      `123-1234567-${String(index).padStart(7, '0')},2025-01-02,USD,Product ${index},1,${index === 0 ? 'Pending' : 'Shipped'}`,
  );
  rows.push('123-1234567-0000000,invalid,USD,Bad row,1,Shipped');
  const file = new File(['x'], 'parts.csv');
  Object.defineProperty(file, 'text', {
    value: async () =>
      `Order ID,Order Date,Currency,Product Name,Quantity,Order Status\n${rows.join('\n')}`,
  });
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  await reviewOrderHistoryCsv(user, file);
  await screen.findByText('Product 0');
  expect(screen.getByText(/1 errors.*1 warnings/i)).toBeInTheDocument();
  const basket = screen.getByText('Product 0').closest('article')!;
  expect(
    within(basket).getByText(/Order or shipment status requires manual review/),
  ).toBeInTheDocument();
  expect(
    within(basket).getByText(/Invalid order ID, date, or currency/),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'View import issues' }));
  expect(screen.getByText(/parts.csv · Row 52/)).toBeInTheDocument();
});

test('reports non-purchase mail as a file error while keeping the valid delivery in the batch', async () => {
  const user = userEvent.setup();
  const account = new File(['x'], 'account.eml');
  Object.defineProperty(account, 'text', {
    value: async () =>
      'From: x@amazon.com\nMessage-ID: <account@amazon.com>\nSubject: Your Amazon verification code is 123456\n\nThere has been a sign-in request.\nYour Orders | Your Account',
  });
  const delivery = new File(['x'], 'delivery.eml');
  Object.defineProperty(delivery, 'text', {
    value: async () =>
      'From: x@amazon.com\nSubject: Delivered 1 item: Safety Equipment\n\nOrder: 000-0000000-0000001',
  });
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  await user.upload(screen.getByLabelText('Amazon emails'), [
    account,
    delivery,
  ]);
  expect(await screen.findByText('delivery.eml')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Could not read this Amazon email',
  );
  expect(
    screen.getByText('Delivered 1 item: Safety Equipment'),
  ).toBeInTheDocument();
  expect(screen.queryByText(/123456/)).not.toBeInTheDocument();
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

test('cancelled reads cannot add rows to a subsequent batch', async () => {
  const user = userEvent.setup();
  let finish!: (value: string) => void;
  const delayed = new File(['x'], 'old.eml');
  Object.defineProperty(delayed, 'text', {
    value: () =>
      new Promise<string>(resolve => {
        finish = resolve;
      }),
  });
  const next = new File(['x'], 'new.eml');
  Object.defineProperty(next, 'text', {
    value: async () =>
      'From: x@amazon.com\nSubject: Delivered new\n\n000-0000000-0000001',
  });
  render(<AmazonEmailNotes transactions={[]} onApplied={vi.fn()} />);
  await user.upload(screen.getByLabelText('Amazon emails'), delayed);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await user.upload(screen.getByLabelText('Amazon emails'), next);
  expect(await screen.findByText('new.eml')).toBeInTheDocument();
  finish('From: x@amazon.com\nSubject: Delivered old\n\n000-0000000-0000001');
  await waitFor(() =>
    expect(screen.queryByText('old.eml')).not.toBeInTheDocument(),
  );
});

test('only eligible Amazon transactions are suggested and closest is first', async () => {
  const user = userEvent.setup();
  const file = new File(['x'], 'order.eml');
  Object.defineProperty(file, 'text', {
    value: async () =>
      'From: x@amazon.com\nDate: Tue, 10 Nov 2026 10:00:00 -0600\nSubject: Delivered\n\n000-0000000-0000001\nOrder Total: USD 12.34',
  });
  render(
    <AmazonEmailNotes
      transactions={[
        {
          id: 'far',
          account: 'a',
          amount: -1234,
          date: '2026-11-06',
          payee_name: 'Amazon',
        },
        {
          id: 'other',
          account: 'a',
          amount: -1234,
          date: '2026-11-10',
          payee_name: 'Other',
        },
        {
          id: 'locked',
          account: 'a',
          amount: -1234,
          date: '2026-11-10',
          payee_name: 'Amazon',
          reconciled: true,
        },
        {
          id: 'near',
          account: 'a',
          amount: -1234,
          date: '2026-11-09',
          payee_name: 'AMZN',
        },
      ]}
      onApplied={vi.fn()}
    />,
  );
  await user.upload(screen.getByLabelText('Amazon emails'), file);
  const group = await screen.findByRole('group', { name: 'Possible matches' });
  expect(
    within(group)
      .getAllByRole('option')
      .map(option => option.getAttribute('value')),
  ).toEqual(['near', 'far']);
  expect(
    screen.queryByRole('option', { name: /locked/ }),
  ).not.toBeInTheDocument();
  expect(
    within(screen.getByRole('group', { name: 'All transactions' })).getByRole(
      'option',
      { name: /Other/ },
    ),
  ).toBeInTheDocument();
});

test('does not replace a batch while attachment is pending', async () => {
  const user = userEvent.setup();
  let finish!: (value: { status: string }) => void;
  mocks.send.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  const file = new File(['x'], 'first.eml');
  Object.defineProperty(file, 'text', {
    value: async () =>
      'From: x@amazon.com\nSubject: Delivered\n\n000-0000000-0000001',
  });
  const later = new File(['x'], 'later.eml');
  Object.defineProperty(later, 'text', {
    value: async () =>
      'From: x@amazon.com\nSubject: Delivered later\n\n000-0000000-0000002',
  });
  const { container } = render(
    <AmazonEmailNotes
      transactions={[
        {
          id: 'tx',
          account: 'a',
          amount: -1234,
          date: '2026-11-10',
          payee_name: 'Amazon',
        },
      ]}
      onApplied={vi.fn()}
    />,
  );
  await user.upload(screen.getByLabelText('Amazon emails'), file);
  await screen.findByText('first.eml');
  await user.selectOptions(screen.getByLabelText('Choose a transaction'), 'tx');
  await user.click(
    screen.getByLabelText('I understand the amount or currency is unknown.'),
  );
  await user.click(
    screen.getByRole('button', { name: 'Attach purchase details' }),
  );
  expect(screen.getByLabelText('Amazon emails')).toBeDisabled();
  fireEvent.drop(container.querySelector('section')!, {
    dataTransfer: { files: [later] },
  });
  finish({ status: 'applied' });
  await waitFor(() =>
    expect(screen.queryByText('first.eml')).not.toBeInTheDocument(),
  );
  expect(screen.queryByText('later.eml')).not.toBeInTheDocument();
});

test('shows the existing attachment and prevents selecting a different transaction', async () => {
  const user = userEvent.setup();
  const contents =
    'From: x@amazon.com\nMessage-ID: <one@amazon.com>\nSubject: Delivered\n\n000-0000000-0000001';
  const file = new File(['x'], 'order.eml');
  Object.defineProperty(file, 'text', { value: async () => contents });
  render(
    <AmazonEmailNotes
      accountId="a"
      transactions={[
        {
          id: 'first',
          account: 'a',
          amount: -1234,
          date: '2026-11-10',
          payee_name: 'Amazon',
          notes: createAmazonPurchaseNote({
            ...parseAmazonEmailPurchase(contents),
            sourceKey: parseAmazonEmailPurchase(contents).sourceKey.replace(
              /:delivery$/,
              ':refund',
            ),
          }),
        },
        {
          id: 'second',
          account: 'a',
          amount: -1234,
          date: '2026-11-11',
          payee_name: 'Other',
        },
      ]}
      onApplied={vi.fn()}
    />,
  );
  await user.upload(screen.getByLabelText('Amazon emails'), file);
  expect(await screen.findByText(/Already attached to:/)).toBeInTheDocument();
  expect(
    screen.queryByRole('option', { name: /Other/ }),
  ).not.toBeInTheDocument();
  expect(
    within(
      screen.getByRole('group', { name: 'All transactions' }),
    ).getAllByRole('option'),
  ).toHaveLength(1);
});
