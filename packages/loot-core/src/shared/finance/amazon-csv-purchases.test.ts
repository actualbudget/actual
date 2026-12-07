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
  it('keeps a single-shipment total as a matching estimate without claiming a settled charge', async () => {
    const result = await parseAmazonCsvPurchases([
      file(
        'Order History.csv',
        'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status,Ship Date,Total Amount\n' +
          '123-1234567-1234567,2025-01-02,USD,Pencils,2,Closed,Shipped,2025-01-04,8.20\n' +
          '123-1234567-1234567,2025-01-02,USD,Paper,1,Closed,Shipped,2025-01-04,3.55\n' +
          '123-1234567-1234567,2025-01-02,USD,Cancelled item,1,Cancelled,,2025-01-04,99.00\n' +
          '123-1234567-1234568,2025-01-02,USD,Folder,1,Closed,Shipped,2025-01-03,6.25\n' +
          '123-1234567-1234568,2025-01-02,USD,Dividers,1,Closed,Shipped,2025-01-05,8.25',
      ),
    ]);
    expect(result.drafts.map(draft => draft.amount)).toEqual([null, null]);
    expect(result.chargeEstimates).toEqual(
      new Map([
        [
          'csv:123-1234567-1234567:order',
          {
            amount: 1175,
            shipmentDates: ['2025-01-04'],
            shipments: [{ date: '2025-01-04', amount: 1175 }],
            canPreselect: true,
          },
        ],
        [
          'csv:123-1234567-1234568:order',
          {
            amount: 1450,
            shipmentDates: ['2025-01-03', '2025-01-05'],
            shipments: [
              { date: '2025-01-03', amount: 625 },
              { date: '2025-01-05', amount: 825 },
            ],
            canPreselect: false,
          },
        ],
      ]),
    );
  });

  it('does not preselect a card charge for a gift-card order', async () => {
    const result = await parseAmazonCsvPurchases([
      file(
        'Order History.csv',
        'Order ID,Order Date,Currency,Product Name,Original Quantity,Order Status,Shipment Status,Ship Date,Total Amount,Payment Method Type\n' +
          '123-1234567-1234567,2025-01-02,USD,Pencils,1,Closed,Shipped,2025-01-04,8.20,Gift Card',
      ),
    ]);
    expect(
      result.chargeEstimates.get('csv:123-1234567-1234567:order'),
    ).toMatchObject({
      amount: 820,
      canPreselect: false,
    });
  });

  it('imports the physical export with original quantities and counts intentional skips once', async () => {
    const header =
      'ASIN,"Billing Address","Carrier Name & Tracking Number",Currency,Department,"Gift Message","Gift Recipient Contact","Gift Sender Name","Item Serial Number","Order Date","Order ID","Order Status","Original Quantity","Payment Method Type","Product Condition","Product Name","Purchase Order Number","Ship Date","Shipment Item Subtotal","Shipment Item Subtotal Tax","Shipment Status","Shipping Address","Shipping Charge","Total Amount","Total Discounts","Unit Price","Unit Price Tax",Website';
    const activeId = '123-1234567-1234567';
    const row = (
      id: string,
      quantity: number,
      product: string,
      status = 'Closed',
      shipment = 'Shipped',
      date = '2025-01-02T23:15:30.123Z',
    ) =>
      `SKU,PRIVATE ADDRESS,,USD,,,,,,${date},${id},${status},${quantity},PRIVATE CARD,,${product},,,,,${shipment},PRIVATE ADDRESS,,12.00,,,,`;
    const current = file(
      'Order History.csv',
      [
        header,
        row(activeId, 2, 'Pencils'),
        row(activeId, 4, 'Folders', 'Closed', 'Shipped and Shipped'),
        row(activeId, 5, 'Pens'),
        row(activeId, 3, 'Cancelled sibling', 'Cancelled', 'Not Available', ''),
        row('123-1234567-1234568', 0, 'Cancelled only', 'Canceled'),
        row(
          '123-1234567-1234569',
          0,
          'Zero only',
          'Closed',
          'Not Available',
          '',
        ),
        row(
          '123-1234567-1234570',
          1,
          'Mixed shipment',
          'Closed',
          'Shipped and Pending',
        ),
        row('123-1234567-1234571', 1, 'Closed alone', 'Closed', ''),
      ].join('\n'),
    );
    const result = await parseAmazonCsvPurchases([current, current]);
    expect(result.errors).toEqual([]);
    expect(result.skipped).toEqual({
      cancelledRetailRows: 2,
      zeroQuantityRetailRows: 1,
      incompleteRefundRows: 0,
    });
    expect(result.warnings.map(warning => warning.orderId)).toEqual([
      '123-1234567-1234570',
      '123-1234567-1234571',
    ]);
    expect(result.drafts).toHaveLength(3);
    expect(result.drafts[0]).toMatchObject({
      sourceKey: 'csv:123-1234567-1234567:order',
      date: '2025-01-02',
      amount: null,
      summary: 'Pencils (quantity 2); Folders (quantity 4); Pens (quantity 5)',
      summaryTruncated: false,
    });
  });

  it('rejects conflicting or invalid quantity values without discarding valid siblings', async () => {
    const result = await parseAmazonCsvPurchases([
      file(
        'Order History.csv',
        [
          'Order ID,Order Date,Currency,Product Name,Original Quantity,Quantity,Order Status',
          ...['2,2', '2,1', ',1', '-1,-1', '1.5,1.5', '0,1'].map(
            quantities =>
              `123-1234567-1234567,2025-01-02,USD,Book,${quantities},Shipped`,
          ),
        ].join('\n'),
      ),
    ]);
    expect(result.drafts).toHaveLength(1);
    expect(result.drafts[0].summary).toBe('Book (quantity 2)');
    expect(result.drafts[0].summaryTruncated).toBe(true);
    expect(result.errors.map(issue => issue.row)).toEqual([3, 4, 5, 6, 7]);
    expect(result.skipped.zeroQuantityRetailRows).toBe(0);
  });

  it('warns when a legacy file has no quantity column while retaining its basket', async () => {
    const result = await parseAmazonCsvPurchases([
      file(
        'legacy.csv',
        'Order ID,Order Date,Currency,Product Name,Order Status\n123-1234567-1234567,2025-01-02,USD,Book,Shipped',
      ),
    ]);
    expect(result.drafts[0].summary).toBe('Book');
    expect(result.warnings).toMatchObject([
      { message: 'Quantity column is missing; assuming one per product row.' },
    ]);
  });

  it('imports completed Refund Details without marking a same-order retail basket incomplete', async () => {
    const result = await parseAmazonCsvPurchases([
      file('retail.csv', `${retailHeader}\n${first}`),
      file(
        'Refund Details.csv',
        [
          '"Creation Date",Currency,"Direct Debit Refund Amount","Disbursement Type","Order ID","Payment Status",Quantity,"Refund Amount","Refund Date","Reversal Amount State","Reversal Reason","Reversal Status",Website',
          ',USD,2.00,Refund,123-1234567-1234567,Completed,3,5.25,2025-01-04T08:00:00.123Z,,,,',
          ',USD,,Refund,123-1234567-1234567,Pending,1,2.00,,,,,',
          ',USD,,Refund,123-1234567-1234567,Completed,1,5.00,invalid,,,,',
          ',USD,,Refund,123-1234567-1234567,Completed,1,1.234,2025-01-04,,,,',
        ].join('\n'),
      ),
    ]);
    expect(result.drafts).toHaveLength(2);
    expect(result.drafts[0].summaryTruncated).toBe(false);
    expect(result.drafts[1]).toMatchObject({ date: '2025-01-04', amount: 525 });
    expect(result.drafts[1].sourceKey).toMatch(/:refund$/);
    expect(result.skipped.incompleteRefundRows).toBe(1);
    expect(result.warnings).toHaveLength(1);
    expect(result.errors.map(issue => issue.row)).toEqual([4, 5]);
    expect(result.errors.map(issue => issue.orderId)).toEqual([
      '123-1234567-1234567',
      '123-1234567-1234567',
    ]);
  });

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
