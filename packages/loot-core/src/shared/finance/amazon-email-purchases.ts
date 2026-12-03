import {
  decodeBase64,
  decodeQuotedPrintable,
  extractVisibleEmailText,
} from './amazon';
import { validateAmazonPurchaseDraft } from './amazon-purchase-notes';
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
  const mailbox = from?.match(/<([^<>]+)>\s*$/)?.[1] ?? from;
  if (
    !from ||
    !rawSubject ||
    !mailbox ||
    !/^[^\s<>@]+@(?:[a-z0-9-]+\.)?amazon\.(?:com|co\.uk|ca|de|fr|it|es|com\.au|co\.jp)$/i.test(
      mailbox,
    )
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
    /(?:^|\n)\s*-*\s*(?:forwarded message|original message)\s*[-:]*/i.test(
      visible,
    )
  ) {
    throw new Error('Email contains multiple or forwarded orders.');
  }
  const orderId = orderIds[0] ?? null;
  const rawDate = header('date') ?? '';
  const dateParts =
    /^(?:[a-z]{3},\s*)?(\d{1,2})\s+([a-z]{3})\s+(\d{4})\b/i.exec(rawDate);
  const calendarTimestamp = dateParts
    ? Date.parse(`${dateParts[1]} ${dateParts[2]} ${dateParts[3]} 00:00:00 GMT`)
    : NaN;
  const calendarDate = Number.isNaN(calendarTimestamp)
    ? null
    : new Date(calendarTimestamp);
  const date =
    calendarDate &&
    !Number.isNaN(Date.parse(rawDate)) &&
    calendarDate.getUTCDate() === Number(dateParts?.[1])
      ? calendarDate.toISOString().slice(0, 10)
      : null;
  const kind =
    /^(?:your\s+)?(?:refund|return(?:ed)?(?:\s+received)?)(?:\b|:)/i.test(
      subject,
    ) ||
    /^[ \t]*(?:refund total|amount refunded)[ \t]*[:-]?[ \t]*[^\r\n]+/im.test(
      visible,
    )
      ? 'refund'
      : /delivered|shipped|shipment/i.test(subject)
        ? 'delivery'
        : 'order';
  const labels =
    kind === 'refund'
      ? 'refund total|amount refunded'
      : 'order total|shipment total';
  const totals = [
    ...visible.matchAll(
      new RegExp(`^[ \\t]*(?:${labels})[ \\t]*[:-]?[ \\t]*([^\\r\\n]+)`, 'gim'),
    ),
  ].map(match => parseTotal(match[1]));
  const first = totals[0];
  const consistent =
    first &&
    totals.every(
      total =>
        total &&
        total.amount === first.amount &&
        total.currency === first.currency,
    );
  const amount = consistent ? first.amount : null;
  const currency = consistent ? first.currency : null;
  const hasPurchaseEvidence =
    orderIds.length > 0 ||
    !!consistent ||
    /\b(?:order confirmation|shipment confirmation|refund (?:issued|processed)|(?:your|the) order (?:has(?: been)?|was|is) (?:shipped|delivered|placed|refunded)|delivered\s+\d+\s+items?\b)/i.test(
      `${subject}\n${visible}`,
    );
  if (!hasPurchaseEvidence) {
    throw new Error('Email does not identify a purchase.');
  }
  const messageId = header('message-id');
  if (!orderId && !messageId) {
    throw new Error('Email has no stable purchase identifier.');
  }
  const identity =
    messageId ?? `${orderId}\n${header('date') ?? ''}\n${subject}\n${visible}`;
  let hash = 2166136261;
  let secondHash = 0x9e3779b9;
  for (const character of identity) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
    secondHash = Math.imul(secondHash ^ character.charCodeAt(0), 2246822519);
  }
  const draft: AmazonPurchaseDraft = {
    sourceKey: `email:${(hash >>> 0).toString(16)}${(secondHash >>> 0).toString(16)}:${kind}`,
    orderId,
    date,
    currency,
    amount: amount && Number.isSafeInteger(amount) ? amount : null,
    summary: subject.slice(0, 200),
    summaryTruncated: subject.length > 200,
  };
  validateAmazonPurchaseDraft(draft);
  return draft;
}

function parseTotal(
  total: string,
): { amount: number; currency: string | null } | null {
  const money =
    /^(USD|CAD|GBP|EUR|CA\$|£|€|\$)?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*$/i.exec(
      total.trim(),
    );
  if (!money) return null;
  const marker = money[1]?.toUpperCase();
  const currency =
    marker === 'CA$'
      ? 'CAD'
      : marker === '£'
        ? 'GBP'
        : marker === '€'
          ? 'EUR'
          : marker === 'USD' ||
              marker === 'CAD' ||
              marker === 'GBP' ||
              marker === 'EUR'
            ? marker
            : null;
  const amount = Math.round(Number(money[2].replaceAll(',', '')) * 100);
  return Number.isSafeInteger(amount) && amount > 0
    ? { amount, currency }
    : null;
}
