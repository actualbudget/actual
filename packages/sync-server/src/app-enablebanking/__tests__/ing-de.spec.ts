import { describe, expect, it } from 'vitest';

import { BankFactory, banks } from '#app-enablebanking/bank-factory';
import IngCountryFallbackBank from '#app-enablebanking/banks/ing_country_fallback';
import IngGermanyBank, { isIngGermany } from '#app-enablebanking/banks/ing_de';
import IntegrationBank from '#app-enablebanking/banks/integration-bank';
import { normalizeTransaction } from '#app-enablebanking/services/enablebanking-service';
import type { EnableBankingTransaction } from '#app-enablebanking/services/enablebanking-service';

describe('ING Germany adapter', () => {
  const ingGermany = { name: 'ING', country: 'DE' };

  describe('isIngGermany', () => {
    it('matches ING Germany by name and country', () => {
      expect(isIngGermany(ingGermany)).toBe(true);
      expect(isIngGermany({ name: ' ing ', country: 'de' })).toBe(true);
    });

    it('does not match ING in another country or another German bank', () => {
      expect(isIngGermany({ name: 'ING', country: 'IT' })).toBe(false);
      expect(isIngGermany({ name: 'Other Bank', country: 'DE' })).toBe(false);
    });
  });

  describe('normalizeTransaction', () => {
    const transaction: EnableBankingTransaction = {
      transaction_amount: { currency: 'EUR', amount: '-12.34' },
      credit_debit_indicator: 'DBIT',
      status: 'BOOK',
      booking_date: '2026-04-01',
      remittance_information: [
        '  mandatereference:,creditorid:,remittanceinformation:Example Shop Sample City Card payment EUR 12.34',
      ],
    };

    it('strips leading metadata from notes and the payee fallback', () => {
      const normalized = normalizeTransaction(transaction, ingGermany);

      expect(normalized.notes).toBe(
        'Example Shop Sample City Card payment EUR 12.34',
      );
      expect(normalized.payeeName).toBe(
        'Example Shop Sample City Card payment EUR 12.34',
      );
    });

    it('detects German metadata when the country is unavailable', () => {
      const normalized = normalizeTransaction(transaction, { name: 'ING' });

      expect(normalized.notes).toBe(
        'Example Shop Sample City Card payment EUR 12.34',
      );
      expect(normalized.payeeName).toBe(
        'Example Shop Sample City Card payment EUR 12.34',
      );
    });

    it('skips empty remittance entries for the payee fallback', () => {
      const normalized = normalizeTransaction(
        {
          ...transaction,
          remittance_information: [
            'mandatereference:,creditorid:,remittanceinformation:',
            'WP-ABRECHNUNG',
          ],
        },
        ingGermany,
      );

      expect(normalized.notes).toBe('WP-ABRECHNUNG');
      expect(normalized.payeeName).toBe('WP-ABRECHNUNG');
    });

    it('preserves inline metadata markers', () => {
      const remittance =
        'WP-ABRECHNUNG creditorid:123 remittanceinformation:detail';
      const normalized = normalizeTransaction(
        { ...transaction, remittance_information: [remittance] },
        ingGermany,
      );

      expect(normalized.notes).toBe(remittance);
      expect(normalized.payeeName).toBe(remittance);
    });

    it('preserves structured counterparty names', () => {
      const normalized = normalizeTransaction(
        { ...transaction, creditor: { name: 'Structured merchant' } },
        ingGermany,
      );

      expect(normalized.payeeName).toBe('Structured merchant');
      expect(normalized.notes).toBe(
        'Example Shop Sample City Card payment EUR 12.34',
      );
    });

    it('does not strip the metadata for other banks', () => {
      const normalized = normalizeTransaction(transaction, {
        name: 'Other Bank',
        country: 'DE',
      });

      expect(normalized.notes).toBe(
        transaction.remittance_information?.[0]?.trim(),
      );
      expect(normalized.payeeName).toBe(
        transaction.remittance_information?.[0]?.trim(),
      );
    });
  });

  it('is selected for ING Germany while the fallback handles missing countries', () => {
    expect(banks).toContain(IngGermanyBank);
    expect(banks).toContain(IngCountryFallbackBank);
    expect(BankFactory(ingGermany)).toBe(IngGermanyBank);
    expect(BankFactory({ name: 'ING' })).toBe(IngCountryFallbackBank);
    expect(BankFactory({ name: 'ING', country: 'FR' })).toBe(IntegrationBank);
    expect(BankFactory({ name: 'Other Bank', country: 'DE' })).toBe(
      IntegrationBank,
    );
  });
});
