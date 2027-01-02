import { describe, expect, it } from 'vitest';

import { BankFactory } from '#app-enablebanking/bank-factory';
import IntegrationBank from '#app-enablebanking/banks/integration-bank';
import SwedbankLatvia, {
  parseSwedbankCardPurchase,
} from '#app-enablebanking/banks/swedbank_lv';
import {
  normalizeTransaction,
  normalizeTransactions,
} from '#app-enablebanking/services/enablebanking-service';
import type { EnableBankingTransaction } from '#app-enablebanking/services/enablebanking-service';

const aspsp = { name: 'Swedbank', country: 'LV' };

const BOOKED_TEXT =
  'PIRKUMS 424242******4242 28.10.2024 22.99 EUR (111111) SOME CREDITOR NAME';
const PENDING_TEXT =
  'PIRKUMS 424242******4242 28.10.24 13:37 22.99 EUR (111111) SOME CREDITOR NAME';
const CREDIT_CARD_TEXT =
  'Bez procentiem līdz 11.01.2027; PIRKUMS 424242******4242 21.12.2026 27.25 EUR (354715) SOME MERCHANT';

function cardPurchase(
  overrides: Partial<EnableBankingTransaction> = {},
): EnableBankingTransaction {
  // Swedbank sends no creditor for card purchases; the debtor is the account
  // holder.
  return {
    entry_reference: '2024103000000001-1',
    transaction_amount: { currency: 'EUR', amount: '22.99' },
    credit_debit_indicator: 'DBIT',
    status: 'BOOK',
    booking_date: '2024-10-30',
    value_date: '2024-10-30',
    transaction_date: '2024-10-28',
    bank_transaction_code: { code: 'PMNT-CCRD-POSD' },
    creditor: null,
    debtor: { name: 'ACCOUNT HOLDER' },
    remittance_information: [BOOKED_TEXT],
    ...overrides,
  };
}

describe('Swedbank Latvia adapter (swedbank-lv)', () => {
  describe('matches', () => {
    it('matches Swedbank in Latvia, case-insensitively', () => {
      expect(SwedbankLatvia.matches(aspsp)).toBe(true);
      expect(
        SwedbankLatvia.matches({ name: ' swedbank ', country: 'lv' }),
      ).toBe(true);
    });

    it('matches Swedbank without a country, as sent after a server restart', () => {
      expect(SwedbankLatvia.matches({ name: 'Swedbank' })).toBe(true);
      expect(SwedbankLatvia.matches({ name: 'Swedbank', country: null })).toBe(
        true,
      );
    });

    it('does not match Swedbank in other countries or other banks', () => {
      expect(SwedbankLatvia.matches({ name: 'Swedbank', country: 'EE' })).toBe(
        false,
      );
      expect(SwedbankLatvia.matches({ name: 'Swedbank', country: 'SE' })).toBe(
        false,
      );
      expect(SwedbankLatvia.matches({ name: 'Citadele', country: 'LV' })).toBe(
        false,
      );
      expect(SwedbankLatvia.matches(undefined)).toBe(false);
    });

    it('is picked by BankFactory', () => {
      expect(BankFactory(aspsp)).toBe(SwedbankLatvia);
      expect(BankFactory({ name: 'Swedbank', country: 'LT' })).toBe(
        IntegrationBank,
      );
    });
  });

  describe('parseSwedbankCardPurchase', () => {
    it('parses a booked card purchase', () => {
      expect(parseSwedbankCardPurchase(BOOKED_TEXT)).toEqual({
        merchant: 'SOME CREDITOR NAME',
        purchaseDate: '2024-10-28',
      });
    });

    it('parses a pending card purchase with a short year and a time', () => {
      expect(parseSwedbankCardPurchase(PENDING_TEXT)).toEqual({
        merchant: 'SOME CREDITOR NAME',
        purchaseDate: '2024-10-28',
      });
    });

    it('parses a credit card purchase after an interest-free prefix', () => {
      expect(parseSwedbankCardPurchase(CREDIT_CARD_TEXT)).toEqual({
        merchant: 'SOME MERCHANT',
        purchaseDate: '2026-12-21',
      });
    });

    it('parses a purchase in another currency', () => {
      expect(
        parseSwedbankCardPurchase(
          'PIRKUMS 424242******4242 02.12.2026 10.24 USD VALŪTAS KURSS 1.084746, KONVERTĀCIJAS MAKSA 0.19 EUR (111111) SOME SHOP INC SAN MATEO',
        ),
      ).toEqual({
        merchant: 'SOME SHOP INC SAN MATEO',
        purchaseDate: '2026-12-02',
      });
    });

    it('takes the first code in brackets, not one in the merchant name', () => {
      expect(
        parseSwedbankCardPurchase(
          'PIRKUMS 424242******4242 28.10.2024 22.99 EUR (111111) SOME SHOP (RIGA) LV',
        )?.merchant,
      ).toBe('SOME SHOP (RIGA) LV');
    });

    it('leaves out the date when it is not a real calendar date', () => {
      expect(
        parseSwedbankCardPurchase(
          'PIRKUMS 424242******4242 31.02.2024 22.99 EUR (111111) SOME SHOP',
        ),
      ).toEqual({ merchant: 'SOME SHOP', purchaseDate: undefined });
    });

    it('returns null for text that is not a card purchase', () => {
      expect(parseSwedbankCardPurchase('Rent for December')).toBeNull();
      expect(
        parseSwedbankCardPurchase('PIRKUMS without the card details'),
      ).toBeNull();
    });
  });

  describe('normalizeTransaction', () => {
    it('uses the merchant as payee and the purchase date as date', () => {
      const result = normalizeTransaction(cardPurchase(), aspsp);

      expect(result.payeeName).toBe('SOME CREDITOR NAME');
      expect(result.date).toBe('2024-10-28');
      expect(result.bookingDate).toBe('2024-10-30');
      expect(result.notes).toBe(BOOKED_TEXT);
      expect(result.transactionAmount.amount).toBe('-22.99');
    });

    it('prefers the transaction date over the date in the text', () => {
      const result = normalizeTransaction(
        cardPurchase({ transaction_date: '2024-10-27' }),
        aspsp,
      );

      expect(result.date).toBe('2024-10-27');
    });

    it.each([undefined, '1970-01-01'])(
      'falls back to the date in the text when the transaction date is %s',
      transaction_date => {
        const result = normalizeTransaction(
          cardPurchase({ transaction_date }),
          aspsp,
        );

        expect(result.date).toBe('2024-10-28');
      },
    );

    // Pending entries come with only a value date: no id, booking date,
    // transaction date or transaction code.
    function pendingPurchase(
      overrides: Partial<EnableBankingTransaction>,
    ): EnableBankingTransaction {
      return cardPurchase({
        entry_reference: undefined,
        status: 'PDNG',
        booking_date: undefined,
        transaction_date: undefined,
        bank_transaction_code: null,
        ...overrides,
      });
    }

    it('handles pending card purchases', () => {
      const result = normalizeTransaction(
        pendingPurchase({
          value_date: '2024-10-28',
          remittance_information: [PENDING_TEXT],
        }),
        aspsp,
      );

      expect(result.booked).toBe(false);
      expect(result.payeeName).toBe('SOME CREDITOR NAME');
      expect(result.date).toBe('2024-10-28');
    });

    it('dates pending credit card purchases by purchase, not by value date', () => {
      const result = normalizeTransaction(
        pendingPurchase({
          transaction_amount: { currency: 'EUR', amount: '27.25' },
          value_date: '2026-12-23',
          remittance_information: [CREDIT_CARD_TEXT],
        }),
        aspsp,
      );

      expect(result.payeeName).toBe('SOME MERCHANT');
      expect(result.date).toBe('2026-12-21');
    });

    it('dates credit card purchases by purchase, not by the later booking', () => {
      const result = normalizeTransaction(
        cardPurchase({
          transaction_amount: { currency: 'EUR', amount: '27.25' },
          booking_date: '2027-01-15',
          value_date: '2027-01-15',
          transaction_date: '2026-12-21',
          remittance_information: [CREDIT_CARD_TEXT],
        }),
        aspsp,
      );

      expect(result.payeeName).toBe('SOME MERCHANT');
      expect(result.date).toBe('2026-12-21');
      expect(result.notes).toBe(CREDIT_CARD_TEXT);
    });

    it('finds the card purchase in a later remittance line', () => {
      const result = normalizeTransaction(
        cardPurchase({
          remittance_information: [
            'Bez procentiem līdz 11.01.2027;',
            BOOKED_TEXT,
          ],
        }),
        aspsp,
      );

      expect(result.payeeName).toBe('SOME CREDITOR NAME');
      expect(result.notes).toBe(
        `Bez procentiem līdz 11.01.2027; ${BOOKED_TEXT}`,
      );
    });

    it('keeps the counterparty name and booking date when the bank sends a name', () => {
      const result = normalizeTransaction(
        cardPurchase({ creditor: { name: 'SOME SHOP SIA' } }),
        aspsp,
      );

      expect(result.payeeName).toBe('SOME SHOP SIA');
      expect(result.date).toBe('2024-10-30');
    });

    it('respects a counterparty name given via editedTransaction', () => {
      const result = SwedbankLatvia.normalizeTransaction(cardPurchase(), {
        creditor: { name: 'SOME SHOP SIA' },
      });

      expect(result.payeeName).toBe('SOME SHOP SIA');
      expect(result.date).toBe('2024-10-30');
    });

    it('leaves other transactions as the generic adapter does', () => {
      const tx = cardPurchase({
        remittance_information: ['Rent for December'],
      });

      expect(normalizeTransaction(tx, aspsp)).toEqual(
        IntegrationBank.normalizeTransaction(tx),
      );
    });

    it('does not change ids derived from the transaction content', () => {
      const tx = cardPurchase({ entry_reference: undefined });

      const [withAdapter] = normalizeTransactions([tx], aspsp);
      const [withoutAdapter] = normalizeTransactions([tx], {
        name: 'Other bank',
      });

      expect(withAdapter.date).not.toBe(withoutAdapter.date);
      expect(withAdapter.transactionId).toMatch(/^derived-/);
      expect(withAdapter.transactionId).toBe(withoutAdapter.transactionId);
    });
  });

  describe('transfer payees', () => {
    function transfer(
      overrides: Partial<EnableBankingTransaction> = {},
    ): EnableBankingTransaction {
      return {
        entry_reference: '2026120100000001-1',
        transaction_amount: { currency: 'EUR', amount: '12.50' },
        credit_debit_indicator: 'DBIT',
        status: 'BOOK',
        booking_date: '2026-12-01',
        creditor: { name: 'JĀNIS BĒRZIŅŠ', organisation_id: null },
        creditor_account: { iban: 'LV00HABA0000000001234' },
        debtor: { name: 'ANNA OZOLA' },
        debtor_account: { iban: 'LV00HABA0000000009876' },
        remittance_information: ['Lunch'],
        ...overrides,
      };
    }

    it('adds the masked recipient IBAN to outgoing transfers', () => {
      const result = normalizeTransaction(transfer(), aspsp);

      expect(result.payeeName).toBe('Jānis Bērziņš (LV00 XXX 1234)');
      expect(result.notes).toBe('Lunch');
      expect(result.date).toBe('2026-12-01');
    });

    it('adds the masked sender IBAN to incoming transfers', () => {
      const result = normalizeTransaction(
        transfer({ credit_debit_indicator: 'CRDT' }),
        aspsp,
      );

      expect(result.payeeName).toBe('Anna Ozola (LV00 XXX 9876)');
    });

    it('adds the IBAN to transfers between own accounts', () => {
      const result = normalizeTransaction(
        transfer({ debtor: { name: 'JĀNIS BĒRZIŅŠ' } }),
        aspsp,
      );

      expect(result.payeeName).toBe('Jānis Bērziņš (LV00 XXX 1234)');
    });

    it('keeps the name as sent for identified organisations', () => {
      const result = normalizeTransaction(
        transfer({
          creditor: {
            name: 'SIA EXAMPLE',
            organisation_id: { identification: '40000000000' },
          },
        }),
        aspsp,
      );

      expect(result.payeeName).toBe('SIA EXAMPLE');
    });

    it('keeps the name as sent without a counterparty IBAN', () => {
      const result = normalizeTransaction(
        transfer({ creditor_account: null }),
        aspsp,
      );

      expect(result.payeeName).toBe('JĀNIS BĒRZIŅŠ');
    });

    it('only changes Latvian accounts when the country is missing', () => {
      const bank = { name: 'Swedbank' };
      const estonian = transfer({
        debtor_account: { iban: 'EE000000000000009876' },
      });

      expect(normalizeTransaction(transfer(), bank).payeeName).toBe(
        'Jānis Bērziņš (LV00 XXX 1234)',
      );
      expect(normalizeTransaction(estonian, bank).payeeName).toBe(
        'JĀNIS BĒRZIŅŠ',
      );
    });
  });
});
