import { parse } from 'csv-parse/browser/esm/sync';

import { getCurrency } from '#shared/currencies';

import { normalizeAmazonPurchaseSummary } from './amazon-purchase-notes';
import type { AmazonPurchaseDraft } from './amazon-purchase-notes';

type CsvFile = { name: string; contents: string };
type CsvIssue = {
  file: string;
  row?: number;
  orderId?: string;
  message: string;
};
type CsvOptions = {
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => void;
};

export type AmazonCsvSkippedRows = {
  cancelledRetailRows: number;
  zeroQuantityRetailRows: number;
  incompleteRefundRows: number;
};

export type AmazonCsvChargeEstimate = Readonly<{
  amount: number;
  shipmentDates: readonly string[];
  shipments: readonly { date: string; amount: number }[];
  canPreselect: boolean;
}>;

export async function parseAmazonCsvPurchases(
  files: CsvFile[],
  options: CsvOptions = {},
): Promise<{
  drafts: AmazonPurchaseDraft[];
  chargeEstimates: ReadonlyMap<string, AmazonCsvChargeEstimate>;
  fileKinds: ReadonlySet<'orders' | 'refunds'>;
  warnings: CsvIssue[];
  errors: CsvIssue[];
  skipped: AmazonCsvSkippedRows;
}> {
  const encoder = new TextEncoder();
  const sizes = files.map(file => encoder.encode(file.contents).length);
  if (
    files.length > 100 ||
    sizes.some(size => size > 10 * 1024 * 1024) ||
    sizes.reduce((a, b) => a + b, 0) > 50 * 1024 * 1024
  ) {
    throw new Error('CSV batch exceeds the file count or size limit.');
  }
  const warnings: CsvIssue[] = [];
  const errors: CsvIssue[] = [];
  const skipped: AmazonCsvSkippedRows = {
    cancelledRetailRows: 0,
    zeroQuantityRetailRows: 0,
    incompleteRefundRows: 0,
  };
  const incompleteOrders = new Set<string>();
  const orders = new Map<
    string,
    {
      dates: Set<string>;
      currencies: Set<string>;
      products: string[];
      estimatedAmount: number;
      lineAmounts: Set<number>;
      amountComplete: boolean;
      shipmentDates: Set<string>;
      shipmentAmounts: Map<string, number>;
      shipmentEvidenceComplete: boolean;
      paymentMethods: Set<string>;
      hasSingleCardEvidence: boolean;
      hasOtherPaymentEvidence: boolean;
    }
  >();
  const refunds: AmazonPurchaseDraft[] = [];
  const seenFiles = new Set<string>();
  const fileKinds = new Set<'orders' | 'refunds'>();
  const refundCounts = new Map<string, number>();
  let rowCount = 0;
  for (const [fileIndex, file] of files.entries()) {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    if (options.signal?.aborted) throw new Error('CSV import cancelled.');
    options.onProgress?.(fileIndex, files.length);
    if (seenFiles.has(file.contents)) continue;
    seenFiles.add(file.contents);
    let records: string[][];
    try {
      records = parse(file.contents, { bom: true, skip_empty_lines: true });
    } catch {
      errors.push({ file: file.name, message: 'Invalid CSV syntax.' });
      continue;
    }
    rowCount += Math.max(0, records.length - 1);
    if (rowCount > 50000) throw new Error('CSV batch exceeds 50,000 rows.');
    const headers =
      records[0]?.map(value =>
        value
          .trim()
          .toLowerCase()
          .replace(/[\s_]+/g, ''),
      ) ?? [];
    if (new Set(headers).size !== headers.length) {
      errors.push({ file: file.name, message: 'Duplicate CSV headers.' });
      continue;
    }
    const index = (...names: string[]) =>
      headers.findIndex(header => names.includes(header));
    const orderIndex = index('orderid');
    const productIndex = index('productname');
    const isRetail = productIndex >= 0;
    const amountIndex = index('amountrefunded', 'refundamount');
    const dateIndex = index(
      productIndex >= 0 ? 'orderdate' : 'refundcompletiondate',
      ...(productIndex >= 0 ? [] : ['refunddate']),
    );
    const currencyIndex = index('currency');
    const statusIndex = index('status', 'paymentstatus');
    if (
      orderIndex < 0 ||
      dateIndex < 0 ||
      currencyIndex < 0 ||
      (productIndex < 0 && (amountIndex < 0 || statusIndex < 0))
    ) {
      errors.push({ file: file.name, message: 'Unsupported CSV headers.' });
      continue;
    }
    fileKinds.add(isRetail ? 'orders' : 'refunds');
    const originalQuantityIndex = index('originalquantity');
    const legacyQuantityIndex = index('quantity');
    const quantityIndex =
      originalQuantityIndex >= 0 ? originalQuantityIndex : legacyQuantityIndex;
    const orderStatusIndex = index('orderstatus');
    const shipmentStatusIndex = index('shipmentstatus');
    const itemAmountIndex = index('totalamount');
    const shipmentDateIndex = index('shipdate');
    const paymentMethodIndex = index('paymentmethodtype');
    const paymentStatusIndices = [index('status'), index('paymentstatus')];
    if (isRetail && quantityIndex < 0) {
      warnings.push({
        file: file.name,
        message: 'Quantity column is missing; assuming one per product row.',
      });
    }
    for (const [recordIndex, record] of records.slice(1).entries()) {
      if (recordIndex % 1000 === 0) {
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        if (options.signal?.aborted) throw new Error('CSV import cancelled.');
      }
      const row = recordIndex + 2;
      const rawOrderId = record[orderIndex]?.trim() ?? '';
      const orderId = /^\d{3}-\d{7}-\d{7}$/.test(rawOrderId)
        ? rawOrderId
        : undefined;
      const orderStatus = record[orderStatusIndex]?.trim().toLowerCase() ?? '';
      const shipmentStatus =
        record[shipmentStatusIndex]?.trim().toLowerCase() ?? '';
      let quantity = 1;
      if (isRetail) {
        if (orderStatus === 'cancelled' || orderStatus === 'canceled') {
          skipped.cancelledRetailRows++;
          continue;
        }
        if (quantityIndex >= 0) {
          const value = readQuantity(record[quantityIndex]);
          if (
            value === null ||
            (originalQuantityIndex >= 0 &&
              legacyQuantityIndex >= 0 &&
              value !== readQuantity(record[legacyQuantityIndex]))
          ) {
            if (orderId) incompleteOrders.add(orderId);
            errors.push({
              file: file.name,
              row,
              orderId,
              message: 'Invalid product or quantity.',
            });
            continue;
          }
          quantity = value;
        }
        if (quantity === 0) {
          skipped.zeroQuantityRetailRows++;
          continue;
        }
      } else if (
        !paymentStatusIndices.some(
          i => i >= 0 && /^completed$/i.test(record[i]?.trim() ?? ''),
        )
      ) {
        skipped.incompleteRefundRows++;
        warnings.push({
          file: file.name,
          row,
          message: 'Refund is not completed and was skipped.',
        });
        continue;
      }
      const date = parseDate(record[dateIndex]?.trim());
      const currency = record[currencyIndex]?.trim().toUpperCase();
      if (!orderId || !date || !validCurrency(currency)) {
        if (isRetail && orderId) incompleteOrders.add(orderId);
        errors.push({
          file: file.name,
          row,
          ...(orderId ? { orderId } : {}),
          message: 'Invalid order ID, date, or currency.',
        });
        continue;
      }
      if (isRetail) {
        const product = normalizeAmazonPurchaseSummary(
          record[productIndex] ?? '',
        );
        if (!product) {
          incompleteOrders.add(orderId);
          errors.push({
            file: file.name,
            row,
            orderId,
            message: 'Invalid product or quantity.',
          });
          continue;
        }
        const order = orders.get(orderId) ?? {
          dates: new Set<string>(),
          currencies: new Set<string>(),
          products: [],
          estimatedAmount: 0,
          lineAmounts: new Set<number>(),
          amountComplete: true,
          shipmentDates: new Set<string>(),
          shipmentAmounts: new Map<string, number>(),
          shipmentEvidenceComplete: true,
          paymentMethods: new Set<string>(),
          hasSingleCardEvidence: true,
          hasOtherPaymentEvidence: false,
        };
        order.dates.add(date);
        order.currencies.add(currency);
        order.products.push(
          `${product}${quantity === 1 ? '' : ` (quantity ${quantity})`}`,
        );
        const itemAmount = parseMoney(
          record[itemAmountIndex] ?? '',
          getCurrency(currency).decimalPlaces,
        );
        if (itemAmount === null) {
          order.amountComplete = false;
        } else {
          order.estimatedAmount += itemAmount;
          order.lineAmounts.add(itemAmount);
        }
        const shipmentDate = parseDate(record[shipmentDateIndex]?.trim());
        if (shipmentDate) {
          order.shipmentDates.add(shipmentDate);
          if (itemAmount !== null) {
            order.shipmentAmounts.set(
              shipmentDate,
              (order.shipmentAmounts.get(shipmentDate) ?? 0) + itemAmount,
            );
          }
        }
        if (
          !shipmentDate ||
          shipmentDate < date ||
          !hasNormalRetailStatus(orderStatus, shipmentStatus)
        ) {
          order.shipmentEvidenceComplete = false;
        }
        const paymentMethod = (record[paymentMethodIndex] ?? '')
          .trim()
          .toLowerCase();
        if (
          paymentMethod &&
          !/^(not available|not applicable|n\/a)$/.test(paymentMethod)
        ) {
          order.paymentMethods.add(paymentMethod);
        }
        if (
          !/^(visa|master\s?card|amex|american express|discover|jcb|diners club)\s*-\s*\d{4}$/.test(
            paymentMethod,
          )
        ) {
          order.hasSingleCardEvidence = false;
          if (order.paymentMethods.has(paymentMethod)) {
            order.hasOtherPaymentEvidence = true;
          }
        }
        orders.set(orderId, order);
        if (!hasNormalRetailStatus(orderStatus, shipmentStatus)) {
          warnings.push({
            file: file.name,
            row,
            orderId,
            message: 'Order or shipment status requires manual review.',
          });
        }
      } else {
        const places = getCurrency(currency).decimalPlaces;
        const amount = parseMoney(record[amountIndex] ?? '', places);
        if (amount === null) {
          errors.push({
            file: file.name,
            row,
            orderId,
            message: 'Invalid refund amount.',
          });
          continue;
        }
        const identity = `${orderId}:${date}:${currency}:${amount}`;
        const occurrence = (refundCounts.get(identity) ?? 0) + 1;
        refundCounts.set(identity, occurrence);
        refunds.push({
          sourceKey: `csv:${hash(identity)}:${occurrence}:refund`,
          orderId,
          date,
          currency,
          amount,
          summary: 'Refund; product scope unknown',
        });
      }
    }
  }
  if (options.signal?.aborted) throw new Error('CSV import cancelled.');
  options.onProgress?.(files.length, files.length);
  const chargeEstimates = new Map<string, AmazonCsvChargeEstimate>();
  const drafts: AmazonPurchaseDraft[] = [...orders.entries()].map(
    ([orderId, order]) => {
      const sourceKey = `csv:${orderId}:order`;
      if (
        order.amountComplete &&
        !incompleteOrders.has(orderId) &&
        order.currencies.size === 1 &&
        order.dates.size === 1 &&
        Number.isSafeInteger(order.estimatedAmount) &&
        order.estimatedAmount <= 1000000000000
      ) {
        chargeEstimates.set(sourceKey, {
          amount: order.estimatedAmount,
          shipmentDates: [...order.shipmentDates].sort(),
          shipments: [...order.shipmentAmounts].map(([date, amount]) => ({
            date,
            amount,
          })),
          canPreselect:
            order.shipmentEvidenceComplete &&
            !order.hasOtherPaymentEvidence &&
            order.paymentMethods.size <= 1 &&
            (order.shipmentDates.size === 1 ||
              (order.hasSingleCardEvidence &&
                order.paymentMethods.size === 1)) &&
            order.lineAmounts.size === order.products.length,
        });
      }
      const summary = order.products.slice(0, 20).join('; ');
      return {
        sourceKey,
        orderId,
        date: order.dates.size === 1 ? [...order.dates][0] : null,
        currency: order.currencies.size === 1 ? [...order.currencies][0] : null,
        amount: null,
        summary: [...summary].slice(0, 4000).join(''),
        summaryTruncated:
          order.products.length > 20 ||
          [...summary].length > 4000 ||
          incompleteOrders.has(orderId),
      };
    },
  );
  return {
    drafts: [...drafts, ...refunds],
    chargeEstimates,
    fileKinds,
    warnings,
    errors,
    skipped,
  };
}

function readQuantity(value: string | undefined): number | null {
  const quantity = value?.trim() ?? '';
  return /^\d{1,6}$/.test(quantity) ? Number(quantity) : null;
}

function hasNormalRetailStatus(orderStatus: string, shipmentStatus: string) {
  const isShipped = /^shipped(?:\s+and\s+shipped)*$/.test(shipmentStatus);
  if (orderStatus === 'closed') return isShipped;
  const normalStatus = /^(?:shipped|delivered|completed)$/;
  return (
    (!!orderStatus || !!shipmentStatus) &&
    (!orderStatus || normalStatus.test(orderStatus)) &&
    (!shipmentStatus || isShipped || normalStatus.test(shipmentStatus))
  );
}

function parseDate(value: string | undefined): string | null {
  if (
    !value ||
    !/^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/.test(
      value,
    )
  ) {
    return null;
  }
  const day = value.slice(0, 10);
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === day
    ? day
    : null;
}

function validCurrency(value: string | undefined): value is string {
  return (
    !!value && /^[A-Z]{3}$/.test(value) && getCurrency(value).code === value
  );
}

function parseMoney(value: string, places: number): number | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match || (match[2]?.length ?? 0) > places) return null;
  const amount =
    Number(match[1]) * 10 ** places +
    Number((match[2] ?? '').padEnd(places, '0') || '0');
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 1000000000000
    ? amount
    : null;
}

function hash(value: string): string {
  let first = 2166136261;
  let second = 0x9e3779b9;
  for (const character of value) {
    first = Math.imul(first ^ character.charCodeAt(0), 16777619);
    second = Math.imul(second ^ character.charCodeAt(0), 2246822519);
  }
  return `${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`;
}
