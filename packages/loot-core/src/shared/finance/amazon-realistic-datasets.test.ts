import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  categorizationFingerprint,
  prepareCategorizationCandidates,
  toCategorizationGatewayCandidate,
} from '#shared/finance-categorization';

import { parseAmazonCsvPurchases } from './amazon-csv-purchases';
import { parseAmazonEmailPurchase } from './amazon-email-purchases';
import {
  extractAmazonPurchaseNotes,
  upsertAmazonPurchaseNote,
} from './amazon-purchase-notes';

// All names, identifiers, addresses, messages, and bank transactions are synthetic.
const emails = [
  {
    id: 'E01',
    subject: 'Delivered: Graph paper notebook',
    body: 'Order: 111-1111111-1111111',
    date: 'Tue, 10 Nov 2026 10:00:00 -0600',
    expected: {
      summary: 'Delivered: Graph paper notebook',
      amount: null,
      currency: null,
      date: '2026-11-10',
    },
  },
  {
    id: 'E02',
    subject: 'Your Amazon order of Tea infuser has shipped!',
    body: 'Order: 111-1111111-1111112\nOrder Total: USD 14.95',
    date: 'Tue, 10 Nov 2026 10:00:00 -0600',
    expected: {
      summary: 'Your Amazon order of Tea infuser has shipped!',
      amount: 1495,
      currency: 'USD',
      date: '2026-11-10',
    },
  },
  {
    id: 'E03',
    subject: 'Refund issued: Storage jars',
    body: 'Order: 111-1111111-1111113\nOrder Total: USD 36.00\nAmount Refunded: USD 12.50',
    date: 'Wed, 11 Nov 2026 09:00:00 -0600',
    expected: {
      summary: 'Refund issued: Storage jars',
      amount: 1250,
      currency: 'USD',
      date: '2026-11-11',
    },
  },
  {
    id: 'E04',
    subject: 'Delivered: Desk lamp',
    body: 'Order: 111-1111111-1111114\nOrder Total: $19.99',
    date: 'Wed, 11 Nov 2026 09:00:00 -0600',
    expected: {
      summary: 'Delivered: Desk lamp',
      amount: 1999,
      currency: null,
      date: '2026-11-11',
    },
  },
  {
    id: 'E05',
    subject: 'Delivered: Paper clips',
    body: 'Order: 111-1111111-1111115\nOrder Total: USD 4.00\nShipment Total: USD 5.00',
    date: 'Wed, 11 Nov 2026 09:00:00 -0600',
    expected: {
      summary: 'Delivered: Paper clips',
      amount: null,
      currency: null,
      date: '2026-11-11',
    },
  },
  {
    id: 'E06',
    subject: 'Delivered: Garden gloves',
    body: 'Order: 111-1111111-1111116',
    date: 'Tue, 10 Nov 2026 23:30:00 -0600',
    expected: {
      summary: 'Delivered: Garden gloves',
      amount: null,
      currency: null,
      date: '2026-11-10',
    },
  },
];

function email(
  subject: string,
  body: string,
  date = 'Tue, 10 Nov 2026 10:00:00 -0600',
) {
  return `From: Amazon <orders@amazon.com>\r\nDate: ${date}\r\nMessage-ID: <${encodeURIComponent(subject)}@example.invalid>\r\nSubject: ${subject}\r\n\r\n${body}`;
}

const retailHeader =
  'Website,Order ID,Order Date,Currency,Product Name,Quantity,Total Owed,Order Status,Shipment Status,Shipping Address,Payment Instrument';
const fixture = (name: string) =>
  readFileSync(
    new URL(
      `./test-fixtures/amazon-purchase-datasets/${name}`,
      import.meta.url,
    ),
    'utf8',
  ).trimEnd();
const partOne = fixture('Retail.OrderHistory.1.csv');
const partTwo = `${retailHeader}\nAmazon.com,222-2222222-2222222,2026-11-01,USD,"Paper ""clips""",1,25.00,Shipped,Shipped,123 Private Lane,card 9999`;
const refunds = fixture('Retail.OrdersReturned.Payments.1.csv');
const file = (name: string, contents: string) => ({ name, contents });

describe('synthetic realistic Amazon datasets', () => {
  it.each(emails)(
    '$id extracts independently specified email fields',
    fixture => {
      const draft = parseAmazonEmailPurchase(
        fixture.id === 'E06'
          ? readFileSync(
              new URL(
                './test-fixtures/amazon-purchase-datasets/delivery.eml',
                import.meta.url,
              ),
              'utf8',
            )
          : email(fixture.subject, fixture.body, fixture.date),
      );
      expect(draft).toMatchObject(fixture.expected);
      expect(draft.sourceKey).toMatch(
        fixture.id === 'E03' ? /:refund$/ : /:delivery$/,
      );
    },
  );

  it('E07 decodes folded encoded subject and base64 HTML', () => {
    const body = btoa(
      '<p>Order: 111-1111111-1111117</p><p>Order Total: USD 8.75</p>',
    );
    const draft = parseAmazonEmailPurchase(
      `From: orders@amazon.com\nDate: Tue, 10 Nov 2026 10:00:00 -0600\nSubject: =?UTF-8?Q?Delivered=3A?=\n =?UTF-8?Q?_Glass_bottle?=\nContent-Type: text/html\nContent-Transfer-Encoding: base64\n\n${body}`,
    );
    expect(draft).toMatchObject({
      summary: 'Delivered: Glass bottle',
      orderId: '111-1111111-1111117',
      amount: 875,
      currency: 'USD',
    });
  });

  it('E08 decodes quoted printable and ignores a text attachment', () => {
    const draft = parseAmazonEmailPurchase(
      'From: orders@amazon.com\nSubject: Delivered: Cotton towels\nContent-Type: multipart/mixed; boundary="synthetic"\n\n--synthetic\nContent-Type: text/plain\nContent-Transfer-Encoding: quoted-printable\n\nOrder: 111-1111111-1111118\nOrder Total: USD 2=39.50\n--synthetic\nContent-Type: text/plain\nContent-Disposition: attachment; filename="invoice.txt"\n\n111-1111111-1111119\n--synthetic--\n',
    );
    expect(draft).toMatchObject({
      orderId: '111-1111111-1111118',
      amount: 2950,
      currency: 'USD',
    });
  });

  it.each([
    [
      'E09',
      'Delivered: Two orders',
      '111-1111111-1111120\n111-1111111-1111121',
    ],
    [
      'E10',
      'Delivered: Forward',
      '---------- Forwarded message ---------\n111-1111111-1111122',
    ],
    [
      'E11',
      'Your Amazon verification code is 123456',
      'Your Orders | Your Account',
    ],
    [
      'E12',
      'Your Amazon password was changed',
      'Review your security settings.',
    ],
  ])('%s rejects unrelated or ambiguous messages', (_id, subject, body) => {
    expect(() => parseAmazonEmailPurchase(email(subject, body))).toThrow();
  });

  it('C01-C04 combine numbered parts, preserve quantity and quote/newline, and deduplicate whole files', async () => {
    const result = await parseAmazonCsvPurchases([
      file('Retail.OrderHistory.1.csv', `\uFEFF${partOne}`),
      file('Retail.OrderHistory.2.csv', partTwo),
      file('copy.csv', `\uFEFF${partOne}`),
    ]);
    expect(result.errors).toEqual([]);
    expect(result.drafts).toHaveLength(1);
    expect(result.drafts[0]).toMatchObject({
      orderId: '222-2222222-2222222',
      date: '2026-11-01',
      currency: 'USD',
      amount: null,
    });
    expect(result.drafts[0].summary).toContain('Pencils, blue');
    expect(result.drafts[0].summary).toContain('Notebook ruled');
    expect(result.drafts[0].summary).toContain('Paper "clips"');
    expect(result.drafts[0].summary.match(/Pencils, blue/g)).toHaveLength(1);
    expect(result.drafts[0].summary).toMatch(/2/);
    expect(result.drafts[0].summary).not.toMatch(/Private|9999/);
  });

  it('C05-C06 imports only the completed refund as a positive inflow', async () => {
    const result = await parseAmazonCsvPurchases([
      file('Retail.OrdersReturned.Payments.1.csv', refunds),
    ]);
    expect(result.errors).toEqual([]);
    expect(result.drafts).toHaveLength(1);
    expect(result.drafts[0]).toMatchObject({
      amount: 675,
      currency: 'USD',
      date: '2026-11-06',
    });
    expect(result.drafts[0].sourceKey).toMatch(/:refund$/);
    expect(result.drafts[0].summary).toMatch(/unknown/i);
    expect(result.warnings).toHaveLength(1);
  });

  it('C07-C08 rejects malformed rows and unsupported headers', async () => {
    const result = await parseAmazonCsvPurchases([
      file(
        'bad.csv',
        'OrderID,AmountRefunded,RefundCompletionDate,Status,Currency\n222-2222222-2222222,6.755,2026-02-30,Completed,USD',
      ),
      file('digital.csv', 'Item,Price\nVideo,10'),
    ]);
    expect(result.drafts).toHaveLength(0);
    expect(result.errors).toHaveLength(2);
  });

  it('P01-P04 passes imported notes through the gateway without unrelated private data or duplicate blocks', async () => {
    const { drafts } = await parseAmazonCsvPurchases([
      file('Retail.OrderHistory.1.csv', partOne),
    ]);
    const draft = drafts[0];
    const notes = upsertAmazonPurchaseNote(
      'Private reminder: secret@example.invalid',
      draft,
    );
    expect(upsertAmazonPurchaseNote(notes, draft)).toBe(notes);
    expect(extractAmazonPurchaseNotes(notes)).toHaveLength(1);
    expect(notes).toContain('Private reminder: secret@example.invalid');
    const transaction = {
      transactionId: 'synthetic-bank-1',
      accountId: 'synthetic-checking',
      amount: -2500,
      date: '2026-11-02',
      payeeName: 'Amazon',
      notes,
    };
    const { candidates } = prepareCategorizationCandidates({
      transactions: [transaction],
      includeCategorized: false,
      currency: 'USD',
      decimalPlaces: 2,
      createCandidateId: () => 'candidate-1',
    });
    const gateway = toCategorizationGatewayCandidate(candidates[0]);
    expect(gateway.direction).toBe('outflow');
    expect(gateway.amazon?.purchases[0].summary).toContain('Pencils, blue');
    expect(gateway.amazon?.purchases[0]).not.toHaveProperty('amount');
    expect(JSON.stringify(gateway)).not.toMatch(
      /secret@example|222-2222222-2222222|Private Lane|9999/,
    );
    expect(categorizationFingerprint(transaction)).not.toBe(
      categorizationFingerprint({ ...transaction, notes: `${notes}\nchanged` }),
    );
  });

  it('P05 serializes a known refund with the synthetic bank inflow', async () => {
    const { drafts } = await parseAmazonCsvPurchases([
      file('refund.csv', refunds),
    ]);
    const transaction = {
      transactionId: 'synthetic-bank-2',
      accountId: 'synthetic-checking',
      amount: 675,
      date: '2026-11-06',
      payeeName: 'Amazon',
      notes: upsertAmazonPurchaseNote('', drafts[0]),
    };
    const { candidates } = prepareCategorizationCandidates({
      transactions: [transaction],
      includeCategorized: false,
      currency: 'USD',
      decimalPlaces: 2,
      createCandidateId: () => 'candidate-2',
    });
    expect(toCategorizationGatewayCandidate(candidates[0])).toMatchObject({
      direction: 'inflow',
      amazon: { purchases: [{ amount: 675, currency: 'USD' }] },
    });
  });

  it('P06 sends a priced email through the canonical note and gateway', () => {
    const draft = parseAmazonEmailPurchase(
      email(emails[1].subject, emails[1].body),
    );
    const notes = upsertAmazonPurchaseNote('Unrelated private note', draft);
    const transaction = {
      transactionId: 'synthetic-bank-3',
      accountId: 'synthetic-checking',
      amount: -1495,
      date: '2026-11-10',
      payeeName: 'Amazon',
      notes,
    };
    const { candidates } = prepareCategorizationCandidates({
      transactions: [transaction],
      includeCategorized: false,
      currency: 'USD',
      decimalPlaces: 2,
      createCandidateId: () => 'candidate-3',
    });
    const gateway = toCategorizationGatewayCandidate(candidates[0]);
    expect(gateway).toMatchObject({
      direction: 'outflow',
      amazon: {
        purchases: [
          {
            summary: 'Your Amazon order of Tea infuser has shipped!',
            amount: 1495,
            currency: 'USD',
          },
        ],
      },
    });
    expect(JSON.stringify(gateway)).not.toMatch(
      /Unrelated private|111-1111111-1111112/,
    );
  });

  it('P07 bounds a large basket before provider serialization', async () => {
    const rows = Array.from(
      { length: 21 },
      (_, index) =>
        `Amazon.com,222-2222222-2222223,2026-11-01,USD,Product ${index},1,25.00,Shipped,Shipped,123 Private Lane,card 9999`,
    );
    const { drafts } = await parseAmazonCsvPurchases([
      file('Retail.OrderHistory.1.csv', `${retailHeader}\n${rows.join('\n')}`),
    ]);
    expect(drafts[0].summaryTruncated).toBe(true);
    expect(drafts[0].summary).not.toContain('Product 20');
    const transaction = {
      transactionId: 'synthetic-bank-4',
      accountId: 'synthetic-checking',
      amount: -2500,
      date: '2026-11-02',
      payeeName: 'Amazon',
      notes: upsertAmazonPurchaseNote('', drafts[0]),
    };
    const { candidates } = prepareCategorizationCandidates({
      transactions: [transaction],
      includeCategorized: false,
      currency: 'USD',
      decimalPlaces: 2,
      createCandidateId: () => 'candidate-4',
    });
    const gateway = toCategorizationGatewayCandidate(candidates[0]);
    expect(
      new TextEncoder().encode(JSON.stringify({ amazon: gateway.amazon }))
        .length,
    ).toBeLessThanOrEqual(8192);
    expect(gateway.amazon?.purchases[0].summary).not.toContain('Product 20');
    expect(gateway.amazon?.truncated).toBe(true);
  });
});
