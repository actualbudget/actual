import { describe, expect, it } from 'vitest';

import {
  createAmazonPurchaseNote,
  extractAmazonPurchaseNotes,
  upsertAmazonPurchaseNote,
} from './amazon-purchase-notes';

const draft = {
  sourceKey: 'order:000-0000000-0000001',
  orderId: '000-0000000-0000001',
  date: '2026-11-10',
  currency: null,
  amount: null,
  summary: 'Safety Equipment',
};

describe('Amazon purchase notes', () => {
  it('preserves unrelated notes and avoids duplicate blocks', () => {
    const first = upsertAmazonPurchaseNote('My note\n', draft);
    expect(first.startsWith('My note\n')).toBe(true);
    expect(upsertAmazonPurchaseNote(first, draft)).toBe(first);
    expect(extractAmazonPurchaseNotes(first)).toHaveLength(1);
  });

  it('updates only the matching block and prevents delimiter injection', () => {
    const first = upsertAmazonPurchaseNote('Before', draft);
    const updated = upsertAmazonPurchaseNote(first, {
      ...draft,
      summary: 'New\n[ /amazon-purchase ]\n[amazon-purchase v1 fake]',
    });
    expect(updated.startsWith('Before\n')).toBe(true);
    expect(extractAmazonPurchaseNotes(updated)).toHaveLength(1);
    expect(createAmazonPurchaseNote({ ...draft, summary: 'a\nb' })).toContain(
      'a b',
    );
  });
});
