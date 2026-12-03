import { describe, expect, it } from 'vitest';

import { parseAmazonEmailPurchase } from './amazon-email-purchases';

describe('Amazon email purchase', () => {
  it('keeps a delivery email without a price as an unknown amount', () => {
    const result = parseAmazonEmailPurchase(
      'From: order-update@amazon.com\r\nDate: Tue, 10 Nov 2026 10:00:00 -0600\r\nSubject: Delivered 1 item: Safety Equipment\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nDelivered today\r\nOrder number: 000-0000000-0000001',
    );
    expect(result).toMatchObject({
      orderId: '000-0000000-0000001',
      date: '2026-11-10',
      amount: null,
      currency: null,
      summary: 'Delivered 1 item: Safety Equipment',
    });
  });
  it('rejects malformed text and messages containing multiple orders', () => {
    expect(() => parseAmazonEmailPurchase('not an email')).toThrow();
    expect(() =>
      parseAmazonEmailPurchase(
        'From: x@amazon.com\nSubject: Test\n\n000-0000000-0000001 000-0000000-0000002',
      ),
    ).toThrow();
  });
  it('decodes folded encoded subjects and HTML base64 while leaving dollar currency ambiguous', () => {
    const html = btoa(
      '<p>Order number: 000-0000000-0000001</p><p>Order Total: $12.34</p>',
    );
    const result = parseAmazonEmailPurchase(
      `From: orders@amazon.com\nDate: Tue, 10 Nov 2026 10:00:00 -0600\nSubject: =?UTF-8?Q?Delivered?=\n =?UTF-8?Q?_Safety_Equipment?=\nContent-Type: text/html\nContent-Transfer-Encoding: base64\n\n${html}`,
    );
    expect(result).toMatchObject({
      summary: 'Delivered Safety Equipment',
      orderId: '000-0000000-0000001',
      amount: 1234,
      currency: null,
    });
  });
  it('ignores attachments and strips bidirectional order markers', () => {
    const result = parseAmazonEmailPurchase(
      'From: orders@amazon.com\nSubject: Delivered\nContent-Type: multipart/mixed; boundary="test"\n\n--test\nContent-Type: text/plain\n\nOrder: 000-0000000-\u200f0000001\n--test\nContent-Type: text/plain\nContent-Disposition: attachment\n\n000-0000000-0000002\n--test--\n',
    );
    expect(result.orderId).toBe('000-0000000-0000001');
  });
});
