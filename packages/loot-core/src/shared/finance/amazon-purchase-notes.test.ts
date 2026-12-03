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
  it('round-trips source truncation and recognizes older complete blocks', () => {
    const partial = createAmazonPurchaseNote({
      ...draft,
      summaryTruncated: true,
    });
    expect(extractAmazonPurchaseNotes(partial)[0].summaryTruncated).toBe(true);
    expect(
      extractAmazonPurchaseNotes(createAmazonPurchaseNote(draft))[0]
        .summaryTruncated,
    ).toBeUndefined();
  });
  it('retains up to 4000 summary code points in the canonical block', () => {
    const summary = 'Book '.repeat(500) + '📚';
    const block = createAmazonPurchaseNote({ ...draft, summary });
    expect(extractAmazonPurchaseNotes(block)[0].summary).toBe(summary);
  });
  it('recognizes a block when the summary boundary falls on whitespace', () => {
    const block = createAmazonPurchaseNote({
      ...draft,
      summary: 'a'.repeat(3999) + ' b',
    });
    expect(extractAmazonPurchaseNotes(block)).toHaveLength(1);
    expect(extractAmazonPurchaseNotes(block)[0].summary).toBe('a'.repeat(3999));
  });
  it('updates the same email identity when its event kind is corrected', () => {
    const existing = upsertAmazonPurchaseNote('', {
      ...draft,
      sourceKey: 'email:abc123:delivery',
    });
    const updated = upsertAmazonPurchaseNote(existing, {
      ...draft,
      sourceKey: 'email:abc123:refund',
      summary: 'Refund',
    });
    expect(extractAmazonPurchaseNotes(updated)).toHaveLength(1);
    expect(updated).toContain('Summary: Refund');
  });
  it('updates the full-line block rather than an earlier inline quotation', () => {
    const block = createAmazonPurchaseNote(draft);
    const notes = `I quoted ${block}\n${block}`;
    const updated = upsertAmazonPurchaseNote(notes, {
      ...draft,
      summary: 'Updated',
    });
    expect(updated).toBe(
      `I quoted ${block}\n${createAmazonPurchaseNote({ ...draft, summary: 'Updated' })}`,
    );
  });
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
