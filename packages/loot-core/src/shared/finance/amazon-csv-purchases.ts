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

export async function parseAmazonCsvPurchases(
  files: CsvFile[],
  options: CsvOptions = {},
): Promise<{
  drafts: AmazonPurchaseDraft[];
  warnings: CsvIssue[];
  errors: CsvIssue[];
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
  const orders = new Map<
    string,
    { dates: Set<string>; currencies: Set<string>; products: string[] }
  >();
  const refunds: AmazonPurchaseDraft[] = [];
  const seenFiles = new Set<string>();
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
    for (const [recordIndex, record] of records.slice(1).entries()) {
      if (recordIndex % 1000 === 0) {
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        if (options.signal?.aborted) throw new Error('CSV import cancelled.');
      }
      const row = recordIndex + 2;
      const orderId = record[orderIndex]?.trim();
      const date = parseDate(record[dateIndex]?.trim());
      const currency = record[currencyIndex]?.trim().toUpperCase();
      if (
        !/^\d{3}-\d{7}-\d{7}$/.test(orderId ?? '') ||
        !date ||
        !validCurrency(currency)
      ) {
        errors.push({
          file: file.name,
          row,
          ...(/^\d{3}-\d{7}-\d{7}$/.test(orderId ?? '') ? { orderId } : {}),
          message: 'Invalid order ID, date, or currency.',
        });
        continue;
      }
      if (productIndex >= 0) {
        const product = normalizeAmazonPurchaseSummary(
          record[productIndex] ?? '',
        );
        const quantityIndex = index('quantity');
        const quantity =
          quantityIndex < 0 ? '1' : record[quantityIndex]?.trim();
        if (!product || !/^[1-9]\d{0,5}$/.test(quantity ?? '')) {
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
        };
        order.dates.add(date);
        order.currencies.add(currency);
        order.products.push(
          `${product}${quantity === '1' ? '' : ` (quantity ${quantity})`}`,
        );
        orders.set(orderId, order);
        const status = [index('orderstatus'), index('shipmentstatus')]
          .filter(i => i >= 0)
          .map(i => record[i]?.trim())
          .filter(Boolean);
        if (
          status.length === 0 ||
          status.some(
            value => !/^(?:shipped|delivered|completed)$/i.test(value),
          )
        ) {
          warnings.push({
            file: file.name,
            row,
            orderId,
            message: 'Order or shipment status requires manual review.',
          });
        }
      } else {
        if (
          ![index('status'), index('paymentstatus')].some(
            i => i >= 0 && /^completed$/i.test(record[i]?.trim() ?? ''),
          )
        ) {
          warnings.push({
            file: file.name,
            row,
            message: 'Refund is not completed and was skipped.',
          });
          continue;
        }
        const places = getCurrency(currency).decimalPlaces;
        const amount = parseMoney(record[amountIndex] ?? '', places);
        if (amount === null) {
          errors.push({
            file: file.name,
            row,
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
  const incompleteOrders = new Set(
    errors.map(issue => issue.orderId).filter(Boolean),
  );
  const drafts: AmazonPurchaseDraft[] = [...orders.entries()].map(
    ([orderId, order]) => {
      const summary = order.products.slice(0, 20).join('; ');
      return {
        sourceKey: `csv:${orderId}:order`,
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
  return { drafts: [...drafts, ...refunds], warnings, errors };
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
