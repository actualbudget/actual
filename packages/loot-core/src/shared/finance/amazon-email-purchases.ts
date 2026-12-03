import {
  decodeBase64,
  decodeQuotedPrintable,
  extractVisibleEmailText,
} from './amazon';
import type { AmazonPurchaseDraft } from './amazon-purchase-notes';

export function parseAmazonEmailPurchase(
  contents: string,
): AmazonPurchaseDraft {
  if (contents.length > 10 * 1024 * 1024) {
    throw new Error('Email is too large.');
  }
  const separator = contents.search(/\r?\n\r?\n/);
  if (separator < 0) throw new Error('Invalid email headers.');
  const headers = contents.slice(0, separator).replace(/\r?\n[ \t]+/g, ' ');
  const header = (name: string) =>
    headers.match(new RegExp(`^${name}:\\s*(.*)$`, 'im'))?.[1]?.trim() ?? null;
  const from = header('from');
  const rawSubject = header('subject');
  if (
    !from ||
    !rawSubject ||
    !/@(?:[a-z0-9-]+\.)?amazon\.[a-z.]+\b/i.test(from)
  ) {
    throw new Error('Not a recognizable Amazon email.');
  }
  const subject = rawSubject
    .replace(
      /=\?([^?]+)\?([bq])\?([^?]*)\?=/gi,
      (_match, _charset: string, encoding: string, value: string) =>
        encoding.toLowerCase() === 'b'
          ? decodeBase64(value)
          : decodeQuotedPrintable(value.replace(/_/g, ' ')),
    )
    .replace(/\s+/g, ' ')
    .trim();
  const visible = extractVisibleEmailText(contents).replace(
    /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
    '',
  );
  const orderIds = [
    ...new Set(
      [...visible.matchAll(/\b\d{3}-\d{7}-\d{7}\b/g)].map(match => match[0]),
    ),
  ];
  if (
    orderIds.length > 1 ||
    /(?:^|\n)\s*(?:forwarded message|original message)\s*[-:]*/i.test(visible)
  ) {
    throw new Error('Email contains multiple or forwarded orders.');
  }
  const orderId = orderIds[0] ?? null;
  const timestamp = Date.parse(header('date') ?? '');
  const date = Number.isNaN(timestamp)
    ? null
    : new Date(timestamp).toISOString().slice(0, 10);
  const total =
    visible.match(
      /(?:^|\n)\s*(?:order total|shipment total|refund total|amount refunded)\s*[:-]?\s*([^\n]+)/i,
    )?.[1] ?? '';
  const currency = /\bUSD\b/i.test(total)
    ? 'USD'
    : /\bCAD\b|CA\$/i.test(total)
      ? 'CAD'
      : /\bGBP\b|£/i.test(total)
        ? 'GBP'
        : /\bEUR\b|€/i.test(total)
          ? 'EUR'
          : null;
  const number = total.match(/\d[\d,]*(?:\.\d{1,2})?/);
  const amount = number
    ? Math.round(Number(number[0].replaceAll(',', '')) * 100)
    : null;
  const messageId = header('message-id');
  if (!orderId && !messageId) {
    throw new Error('Email has no stable purchase identifier.');
  }
  const identity = orderId ?? messageId ?? '';
  let hash = 2166136261;
  for (const character of identity) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  const kind = /refund|return/i.test(subject)
    ? 'refund'
    : /delivered|shipped|shipment/i.test(subject)
      ? 'delivery'
      : 'order';
  return {
    sourceKey: `email:${orderId ?? (hash >>> 0).toString(16)}:${kind}`,
    orderId,
    date,
    currency,
    amount: amount && Number.isSafeInteger(amount) ? amount : null,
    summary: subject.slice(0, 200),
  };
}
