import IntegrationBank from '#app-gocardless/banks/integration-bank';
import type {
  Balance,
  Transaction,
} from '#app-gocardless/gocardless-node.types';
import type { DetailedAccountWithInstitution } from '#app-gocardless/gocardless.types';
import {
  mockExtendAccountsAboutInstitutions,
  mockInstitution,
} from '#app-gocardless/services/tests/fixtures';

describe('IntegrationBank', () => {
  describe('normalizeAccount', () => {
    const account = mockExtendAccountsAboutInstitutions[0];

    it('should return a normalized account object', () => {
      const normalizedAccount = IntegrationBank.normalizeAccount(account);
      expect(normalizedAccount).toEqual({
        account_id: account.id,
        institution: mockInstitution,
        mask: '4321',
        iban: account.iban,
        name: 'account-example-one (XXX 4321) PLN',
        official_name: 'Savings Account for Individuals (Retail)',
        type: 'checking',
      });
    });

    it('should return a normalized account object with masked value "0000" when no iban property is provided', () => {
      const normalizedAccount = IntegrationBank.normalizeAccount({
        ...account,
        iban: undefined,
      } as unknown as DetailedAccountWithInstitution);
      expect(normalizedAccount).toEqual({
        account_id: account.id,
        institution: mockInstitution,
        mask: '0000',
        iban: null,
        name: 'account-example-one PLN',
        official_name: 'Savings Account for Individuals (Retail)',
        type: 'checking',
      });
    });
  });

  describe('sortTransactions', () => {
    const transactions = [
      {
        date: '2022-01-01',
        bookingDate: '2022-01-01',
        transactionAmount: { amount: '100', currency: 'EUR' },
      },
      {
        date: '2022-01-03',
        bookingDate: '2022-01-03',
        transactionAmount: { amount: '100', currency: 'EUR' },
      },
      {
        date: '2022-01-02',
        bookingDate: '2022-01-02',
        transactionAmount: { amount: '100', currency: 'EUR' },
      },
    ];

    it('should return transactions sorted by bookingDate', () => {
      const sortedTransactions = IntegrationBank.sortTransactions(transactions);
      expect(sortedTransactions).toEqual([
        {
          date: '2022-01-03',
          bookingDate: '2022-01-03',
          transactionAmount: { amount: '100', currency: 'EUR' },
        },
        {
          date: '2022-01-02',
          bookingDate: '2022-01-02',
          transactionAmount: { amount: '100', currency: 'EUR' },
        },
        {
          date: '2022-01-01',
          bookingDate: '2022-01-01',
          transactionAmount: { amount: '100', currency: 'EUR' },
        },
      ]);
    });
  });

  describe('calculateStartingBalance', () => {
    const transactions: Transaction[] = [
      {
        bookingDate: '2022-01-01',
        transactionAmount: { amount: '100', currency: 'EUR' },
      },
      {
        bookingDate: '2022-02-01',
        transactionAmount: { amount: '100', currency: 'EUR' },
      },
      {
        bookingDate: '2022-03-01',
        transactionAmount: { amount: '100', currency: 'EUR' },
      },
    ];

    const balances: Balance[] = [
      {
        balanceAmount: { amount: '1000.00', currency: 'EUR' },
        balanceType: 'interimBooked',
      },
    ];

    it('should return 0 when no transactions or balances are provided', () => {
      const startingBalance = IntegrationBank.calculateStartingBalance([], []);
      expect(startingBalance).toEqual(0);
    });

    it('should return 70000 when transactions and balances are provided', () => {
      const startingBalance = IntegrationBank.calculateStartingBalance(
        transactions,
        balances,
      );
      expect(startingBalance).toEqual(70000);
    });
  });

  describe('normalizeTransaction', () => {
    const transaction: Transaction = {
      transactionAmount: { amount: '-12.50', currency: 'EUR' },
      remittanceInformationUnstructured: 'PRELEVEMENT',
    };

    it('falls back to the value date when the booking date is the 1970-01-01 placeholder', () => {
      const normalized = IntegrationBank.normalizeTransaction(
        { ...transaction, bookingDate: '1970-01-01', valueDate: '2026-12-09' },
        true,
      );
      expect(normalized?.date).toBe('2026-12-09');
      expect(normalized?.bookingDate).toBe('2026-12-09');
    });

    it('treats a 1970-01-01 bookingDateTime as missing too', () => {
      const normalized = IntegrationBank.normalizeTransaction(
        {
          ...transaction,
          bookingDateTime: '1970-01-01T00:00:00Z',
          valueDate: '2026-12-09',
        },
        true,
      );
      expect(normalized?.date).toBe('2026-12-09');
    });

    it('skips a transaction whose only dates are the 1970-01-01 placeholder', () => {
      expect(
        IntegrationBank.normalizeTransaction(
          {
            ...transaction,
            bookingDate: '1970-01-01',
            valueDate: '1970-01-01',
          },
          true,
        ),
      ).toBeNull();
    });

    it('keeps a real booking date', () => {
      const normalized = IntegrationBank.normalizeTransaction(
        { ...transaction, bookingDate: '2026-12-10', valueDate: '2026-12-11' },
        true,
      );
      expect(normalized?.date).toBe('2026-12-10');
      expect(normalized?.bookingDate).toBe('2026-12-10');
    });
  });
});
