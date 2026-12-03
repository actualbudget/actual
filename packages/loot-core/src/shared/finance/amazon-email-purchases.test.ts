import { describe, expect, it } from 'vitest';

import { parseAmazonEmailPurchase } from './amazon-email-purchases';

describe('Amazon email purchase', () => {
  it.each([
    ['Tue, 10 Nov 2026 23:30:00 -0600', '2026-11-10'],
    ['Tue, 10 Nov 2026 00:30:00 +0900', '2026-11-10'],
  ])('preserves the email calendar day for timezone %s', (date, expected) => {
    const result = parseAmazonEmailPurchase(
      `From: orders@amazon.com\nDate: ${date}\nSubject: Delivered\n\n000-0000000-0000001`,
    );
    expect(result.date).toBe(expected);
  });
  it.each([
    ['Delivered: Synthetic Book', 'Order Total: USD 12.34', 1234, 'delivery'],
    ['Your Amazon update', 'Amount Refunded: USD 20.00', 2000, 'refund'],
  ])(
    'accepts an unambiguous labeled total without an order ID: %s',
    (subject, body, amount, kind) => {
      const result = parseAmazonEmailPurchase(
        `From: orders@amazon.com\nMessage-ID: <purchase@amazon.com>\nSubject: ${subject}\n\n${body}`,
      );
      expect(result).toMatchObject({ orderId: null, amount, currency: 'USD' });
      expect(result.sourceKey).toMatch(new RegExp(`:${kind}$`));
    },
  );
  it('rejects an ambiguous total when no other purchase evidence exists', () => {
    expect(() =>
      parseAmazonEmailPurchase(
        'From: orders@amazon.com\nMessage-ID: <account@amazon.com>\nSubject: Account update\n\nOrder Total: USD 12.34 / CAD 17.50',
      ),
    ).toThrow();
  });
  it.each([
    [
      'Your Amazon verification code is 123456',
      'There has been a sign-in request.\nYour Orders | Your Account',
    ],
    [
      'Your Amazon account password was changed',
      'Review your account security settings.',
    ],
  ])(
    'rejects account mail with a message ID but no purchase evidence: %s',
    (subject, body) => {
      expect(() =>
        parseAmazonEmailPurchase(
          `From: orders@amazon.com\nMessage-ID: <account@amazon.com>\nSubject: ${subject}\n\n${body}`,
        ),
      ).toThrow();
    },
  );
  it('accepts a vague subject when the body identifies a purchase', () => {
    const result = parseAmazonEmailPurchase(
      'From: orders@amazon.com\nMessage-ID: <purchase@amazon.com>\nSubject: Your Amazon update\n\nYour order has shipped.',
    );
    expect(result.summary).toBe('Your Amazon update');
    expect(result.amount).toBeNull();
  });
  it('keeps conflicting applicable totals unknown and accepts repeated identical totals', () => {
    const make = (totals: string) =>
      parseAmazonEmailPurchase(
        `From: orders@amazon.com\nSubject: Delivered\n\n000-0000000-0000001\n${totals}`,
      );
    expect(
      make('Order Total: USD 12.34\nOrder Total: CAD 17.50'),
    ).toMatchObject({ amount: null, currency: null });
    expect(
      make('Order Total: USD 12.34\nOrder Total: USD 12.34'),
    ).toMatchObject({ amount: 1234, currency: 'USD' });
    expect(
      make('Order Total: USD 12.34\nShipment Total: USD 13.00'),
    ).toMatchObject({ amount: null, currency: null });
  });
  it('uses refund amounts rather than the original order total', () => {
    const result = parseAmazonEmailPurchase(
      'From: orders@amazon.com\nSubject: Refund issued\n\n000-0000000-0000001\nOrder Total: USD 100.00\nAmount Refunded: USD 20.00',
    );
    expect(result).toMatchObject({ amount: 2000, currency: 'USD' });
  });
  it('recognizes an indented refund label when the subject is neutral', () => {
    const result = parseAmazonEmailPurchase(
      'From: orders@amazon.com\nSubject: Your Amazon update\n\n000-0000000-0000001\nOrder Total: USD 100.00\n  Amount Refunded: USD 20.00',
    );
    expect(result).toMatchObject({ amount: 2000, currency: 'USD' });
    expect(result.sourceKey).toMatch(/:refund$/);
  });
  it('retains the message identity when its event kind changes', () => {
    const make = (subject: string) =>
      parseAmazonEmailPurchase(
        `From: orders@amazon.com\nMessage-ID: <same@amazon.com>\nSubject: ${subject}\n\n000-0000000-0000001`,
      );
    expect(
      make('Delivered').sourceKey.replace(/:(?:delivery|refund|order)$/, ''),
    ).toBe(
      make('Refund issued').sourceKey.replace(
        /:(?:delivery|refund|order)$/,
        '',
      ),
    );
  });
  it.each(['EUR 12,34', 'USD 12.345', 'USD 12.34 / CAD 17.50'])(
    'does not guess ambiguous total %s',
    total => {
      const result = parseAmazonEmailPurchase(
        `From: orders@amazon.com\nSubject: Delivered\n\nOrder: 000-0000000-0000001\nOrder Total: ${total}`,
      );
      expect(result.amount).toBeNull();
      expect(result.currency).toBeNull();
    },
  );
  it('does not mistake a product name for a refund and distinguishes messages for one order', () => {
    const make = (id: string) =>
      parseAmazonEmailPurchase(
        `From: orders@amazon.com\nMessage-ID: <${id}@amazon.com>\nSubject: Delivered 1 item: Return Address Labels\n\nOrder: 000-0000000-0000001`,
      );
    expect(make('one').sourceKey).not.toBe(make('two').sourceKey);
    expect(make('one').sourceKey).toMatch(/:delivery$/);
  });
  it('rejects invalid sender domains, empty decoded subjects and forwarded chains', () => {
    expect(() =>
      parseAmazonEmailPurchase(
        'From: x@amazon.com.example.net\nSubject: Delivered\n\n000-0000000-0000001',
      ),
    ).toThrow();
    expect(() =>
      parseAmazonEmailPurchase(
        'From: x@amazon.com\nSubject: =?UTF-8?Q?___?=\n\n000-0000000-0000001',
      ),
    ).toThrow();
    expect(() =>
      parseAmazonEmailPurchase(
        'From: x@amazon.com\nSubject: Delivered\n\n---------- Forwarded message ---------\n000-0000000-0000001',
      ),
    ).toThrow();
  });
  it('accepts a multipart quoted-printable amountless delivery', () => {
    const result = parseAmazonEmailPurchase(
      'From: order-update@amazon.com\r\nDate: Tue, 10 Nov 2026 10:00:00 -0600\r\nSubject: Delivered 1 item: Safety Equipment\r\nContent-Type: multipart/alternative; boundary="abc"\r\n\r\n--abc\r\nContent-Type: text/plain\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nDelivered today\r\nOrder number: 000-0000000-0000001\r\n--abc--\r\n',
    );
    expect(result).toMatchObject({
      amount: null,
      orderId: '000-0000000-0000001',
      summary: 'Delivered 1 item: Safety Equipment',
    });
  });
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
