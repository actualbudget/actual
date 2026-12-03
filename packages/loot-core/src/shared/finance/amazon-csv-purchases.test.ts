import { describe, expect, it } from 'vitest';

import { parseAmazonCsvPurchases } from './amazon-csv-purchases';

const retailHeader =
  'Order ID,Order Date,Currency,Product Name,Quantity,Total Owed,Order Status,Shipment Status,Shipping Address';
const first =
  '123-1234567-1234567,2025-01-02,USD,"Pencils, blue",2,12.00,Shipped,Shipped,Secret address';
const second =
  '123-1234567-1234567,2025-01-02,USD,"Paper\nnotebook",1,12.00,Shipped,Shipped,Secret address';
const file = (name: string, contents: string) => ({ name, contents });

describe('Amazon CSV purchases', () => {
  it('reports unusable product text and keeps a valid sibling', async () => {
    const invalid =
      '123-1234567-1234567,2025-01-02,USD,[],1,4.00,Shipped,Shipped,Private';
    const hidden = `123-1234567-1234567,2025-01-02,USD,${'['.repeat(4000)}book,1,4.00,Shipped,Shipped,Private`;
    const result = await parseAmazonCsvPurchases([
      file('retail.csv', `${retailHeader}\n${invalid}\n${hidden}`),
    ]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].orderId).toBe('123-1234567-1234567');
    expect(result.drafts).toHaveLength(1);
    expect(result.drafts[0].summaryTruncated).toBe(true);
    expect(result.drafts[0].summary).toContain('book');
  });
  it('accepts validated ISO timestamps while preserving the stated calendar day', async () => {
    const row = first.replace('2025-01-02', '2025-01-02T23:15:30-06:00');
    const result = await parseAmazonCsvPurchases([
      file('retail.csv', `${retailHeader}\n${row}`),
    ]);
    expect(result.drafts[0].date).toBe('2025-01-02');
    const invalid = await parseAmazonCsvPurchases([
      file(
        'retail.csv',
        `${retailHeader}\n${first.replace('2025-01-02', '2025-01-02T99:15:30Z')}`,
      ),
    ]);
    expect(invalid.drafts).toHaveLength(0);
    expect(invalid.errors).toHaveLength(1);
  });

  it('accepts either completed status column when both are present', async () => {
    const data =
      'OrderID,AmountRefunded,RefundCompletionDate,Status,Payment Status,Currency\n123-1234567-1234567,5.25,2025-01-04,Pending,Completed,USD';
    const result = await parseAmazonCsvPurchases([file('refund.csv', data)]);
    expect(result.drafts).toHaveLength(1);
    expect(result.drafts[0].amount).toBe(525);
  });
  it('keeps product occurrences and leaves repeated aggregate amounts unknown', async () => {
    const result = await parseAmazonCsvPurchases([
      file(
        'Retail.OrderHistory.1.csv',
        `\uFEFF${retailHeader}\n${first}\n${second}\n${first}`,
      ),
    ]);
    expect(result.errors).toEqual([]);
    expect(result.drafts).toHaveLength(1);
    expect(result.drafts[0]).toMatchObject({
      orderId: '123-1234567-1234567',
      date: '2025-01-02',
      currency: 'USD',
      amount: null,
    });
    expect(result.drafts[0].summary).toContain('Pencils, blue');
    expect(result.drafts[0].summary.match(/Pencils, blue/g)).toHaveLength(2);
    expect(result.drafts[0].summary).toContain('Paper notebook');
    expect(result.drafts[0].summary).not.toContain('Secret');
  });

  it('deduplicates identical whole files and merges numbered parts with stable identity', async () => {
    const one = file('Retail.OrderHistory.1.csv', `${retailHeader}\n${first}`);
    const two = file('Retail.OrderHistory.2.csv', `${retailHeader}\n${second}`);
    const result = await parseAmazonCsvPurchases([one, one, two]);
    const again = await parseAmazonCsvPurchases([two, one]);
    expect(result.drafts).toHaveLength(1);
    expect(result.drafts[0].summary.match(/Pencils, blue/g)).toHaveLength(1);
    expect(result.drafts[0].sourceKey).toBe(again.drafts[0].sourceKey);
  });

  it('only creates completed refunds and uses positive minor units', async () => {
    const data =
      'OrderID,AmountRefunded,RefundCompletionDate,Status,Currency\n123-1234567-1234567,5.25,2025-01-04,Completed,USD\n123-1234567-1234567,2.00,2025-01-05,Pending,USD';
    const result = await parseAmazonCsvPurchases([
      file('Retail.OrdersReturned.Payments.1.csv', data),
    ]);
    expect(result.drafts).toHaveLength(1);
    expect(result.drafts[0]).toMatchObject({
      amount: 525,
      currency: 'USD',
      date: '2025-01-04',
    });
    expect(result.drafts[0].sourceKey).toMatch(/:refund$/);
    expect(result.drafts[0].summary).toMatch(/unknown/i);
    expect(result.warnings).toHaveLength(1);
  });

  it('reports unsupported schemas and malformed dates and amounts', async () => {
    const data =
      'OrderID,AmountRefunded,RefundCompletionDate,Status,Currency\n123-1234567-1234567,1.234,2025-02-30,Completed,USD';
    const result = await parseAmazonCsvPurchases([
      file('unsupported.csv', 'a,b\n1,2'),
      file('refund.csv', data),
    ]);
    expect(result.drafts).toHaveLength(0);
    expect(result.errors).toHaveLength(2);
  });

  it('rejects oversized batches and honors cancellation', async () => {
    await expect(
      parseAmazonCsvPurchases(
        Array.from({ length: 101 }, () => file('a.csv', '')),
      ),
    ).rejects.toThrow();
    const controller = new AbortController();
    controller.abort();
    await expect(
      parseAmazonCsvPurchases([file('a.csv', '')], {
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });

  it('limits rows without silently returning a partial batch', async () => {
    const data = `${retailHeader}\n${Array(50001).fill(first).join('\n')}`;
    await expect(
      parseAmazonCsvPurchases([file('large.csv', data)]),
    ).rejects.toThrow(/50,000/);
  });

  it('reports uncertain statuses and truncates long baskets visibly', async () => {
    const rows = Array.from(
      { length: 21 },
      (_, index) =>
        `123-1234567-1234567,2025-01-02,USD,Product ${index},1,4.00,Pending,Pending,Private`,
    );
    const result = await parseAmazonCsvPurchases([
      file('part.csv', `${retailHeader}\n${rows.join('\n')}`),
    ]);
    expect(result.warnings).toHaveLength(21);
    expect(result.drafts[0].summaryTruncated).toBe(true);
    expect(result.drafts[0].summary).not.toContain('Product 20');
    expect(result.drafts[0].amount).toBeNull();
  });

  it('can cancel while a multi-file batch is running', async () => {
    const controller = new AbortController();
    const promise = parseAmazonCsvPurchases(
      [
        file('one.csv', `${retailHeader}\n${first}`),
        file('two.csv', `${retailHeader}\n${second}`),
      ],
      {
        signal: controller.signal,
        onProgress: completed => {
          if (completed === 1) controller.abort();
        },
      },
    );
    await expect(promise).rejects.toThrow(/cancel/i);
  });
});
