import type { PeaOperationType, PeaParseError, PeaParseResult } from './types';

// PEA operations are described by structured tags in the transaction
// notes, for example: #achat #qte:10 #cours:100.00 #frais:1.99
//
// - exactly one operation tag: #achat, #vente, #dividende, #versement
//   or #retrait;
// - #qte: and #cours: are required for achat/vente and forbidden for
//   the other operations; #frais: is optional and defaults to 0;
// - decimal point and comma are both accepted when reading;
// - amounts are signed from the account's point of view: achat and
//   retrait are negative, vente, dividende and versement are positive;
// - for achat/vente the amount must match quantity, price and fees
//   within max(0.02 EUR, 0.1% of the amount).
//
// Anything else is malformed: the transaction is reported with typed
// errors and excluded from the calculations until it is fixed.

const OPERATION_TYPES: PeaOperationType[] = [
  'achat',
  'vente',
  'dividende',
  'versement',
  'retrait',
];

const STRUCTURED_KEYS = ['qte', 'cours', 'frais'] as const;
type StructuredKey = (typeof STRUCTURED_KEYS)[number];

const NEGATIVE_OPERATIONS: PeaOperationType[] = ['achat', 'retrait'];

function extractRawTags(notes: string): string[] {
  // Same tag boundaries as the rest of Actual: a tag starts at a '#'
  // that is not itself escaped by another '#', and runs until
  // whitespace or the next '#'. Unlike extractTagsFromText, duplicates
  // are kept so they can be reported.
  const tags: string[] = [];
  for (const match of notes.matchAll(/(?<!#)#([^#\s]+)/g)) {
    if (match[1]) {
      tags.push(match[1]);
    }
  }
  return tags;
}

function parseTagNumber(raw: string): number | null {
  if (!/^-?\d+(?:[.,]\d+)?$/.test(raw)) {
    return null;
  }
  return Number(raw.replace(',', '.'));
}

export function parsePeaTags(
  notes: string | null,
  amount: number,
): PeaParseResult {
  const errors: PeaParseError[] = [];
  const tags = extractRawTags(notes ?? '');

  const operations: PeaOperationType[] = [];
  const structured = new Map<StructuredKey, string[]>();
  for (const tag of tags) {
    const lower = tag.toLowerCase();
    const operation = OPERATION_TYPES.find(type => type === lower);
    if (operation) {
      operations.push(operation);
      continue;
    }
    const separator = lower.indexOf(':');
    if (separator > 0) {
      const key = STRUCTURED_KEYS.find(
        candidate => candidate === lower.slice(0, separator),
      );
      if (key) {
        const values = structured.get(key) ?? [];
        values.push(tag.slice(separator + 1));
        structured.set(key, values);
      }
    }
    // Any other tag is a free-form Actual tag and is ignored.
  }

  for (const [key, values] of structured) {
    if (values.length > 1) {
      errors.push({ code: 'duplicate-tag', detail: `#${key}:` });
    }
  }

  if (operations.length === 0) {
    errors.push({ code: 'missing-operation' });
    return { ok: false, errors };
  }
  if (operations.length > 1) {
    errors.push({
      code: 'multiple-operations',
      detail: operations.map(type => `#${type}`).join(' '),
    });
    return { ok: false, errors };
  }
  const type = operations[0];
  if (!type) {
    // Unreachable: the length checks above cover this.
    return { ok: false, errors };
  }
  const isTrade = type === 'achat' || type === 'vente';

  const numbers = new Map<StructuredKey, number>();
  for (const key of STRUCTURED_KEYS) {
    const values = structured.get(key);
    const raw = values?.length === 1 ? values[0] : undefined;
    if (raw === undefined) {
      continue;
    }
    const value = parseTagNumber(raw);
    if (value === null) {
      errors.push({ code: 'invalid-number', detail: `#${key}:${raw}` });
    } else {
      numbers.set(key, value);
    }
  }

  if (isTrade) {
    if (!structured.has('qte')) {
      errors.push({ code: 'missing-quantity' });
    }
    if (!structured.has('cours')) {
      errors.push({ code: 'missing-price' });
    }
  } else {
    for (const key of ['qte', 'cours'] as const) {
      if (structured.has(key)) {
        errors.push({ code: 'forbidden-tag', detail: `#${key}:` });
      }
    }
  }

  const quantity = numbers.get('qte') ?? null;
  const price = numbers.get('cours') ?? null;
  const fees = numbers.get('frais') ?? 0;

  if (quantity !== null && quantity <= 0) {
    errors.push({ code: 'non-positive-quantity', detail: `#qte:${quantity}` });
  }
  if (price !== null && price <= 0) {
    errors.push({ code: 'non-positive-price', detail: `#cours:${price}` });
  }
  if (fees < 0) {
    errors.push({ code: 'negative-fees', detail: `#frais:${fees}` });
  }

  const expectsNegative = NEGATIVE_OPERATIONS.includes(type);
  if (expectsNegative ? amount >= 0 : amount <= 0) {
    errors.push({ code: 'sign-mismatch', detail: `#${type}` });
  }

  if (
    isTrade &&
    quantity !== null &&
    quantity > 0 &&
    price !== null &&
    price > 0 &&
    fees >= 0
  ) {
    const expectedCents =
      type === 'achat'
        ? quantity * price * 100 + fees * 100
        : quantity * price * 100 - fees * 100;
    const actualCents = type === 'achat' ? Math.abs(amount) : amount;
    const toleranceCents = Math.max(2, Math.abs(amount) * 0.001);
    if (Math.abs(expectedCents - actualCents) > toleranceCents + 1e-9) {
      errors.push({ code: 'amount-mismatch', detail: `#${type}` });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  if (type === 'achat' || type === 'vente') {
    // No errors implies quantity and price are present and valid.
    return {
      ok: true,
      operation: {
        type,
        quantity: quantity as number,
        price: price as number,
        fees,
      },
    };
  }
  return {
    ok: true,
    operation: { type, quantity: null, price: null, fees },
  };
}
