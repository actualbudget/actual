import SwedbankHabaLV22 from '#app-gocardless/banks/swedbank_habalv22';
import type { Transaction } from '#app-gocardless/gocardless-node.types';

describe('#normalizeTransaction', () => {
  const bookedCardTransaction = {
    transactionId: '2024102900000000-1',
    bookingDate: '2024-10-29',
    valueDate: '2024-10-29',
    transactionAmount: {
      amount: '-22.99',
      currency: 'EUR',
    },
    creditorName: 'SOME CREDITOR NAME',
    remittanceInformationUnstructured:
      'PIRKUMS 424242******4242 28.10.2024 22.99 EUR (111111) SOME CREDITOR NAME',
    bankTransactionCode: 'PMNT-CCRD-POSD',
    internalTransactionId: 'fa000f86afb2cc7678bcff0000000000',
  };

  it('extracts card transaction date', () => {
    expect(
      SwedbankHabaLV22.normalizeTransaction(bookedCardTransaction, true)?.date,
    ).toEqual('2024-10-28');
  });

  it.each([
    ['regular text', 'Some info'],
    ['partial card text', 'PIRKUMS xxx'],
    ['null value', null],
  ])('normalizes non-card transaction with %s', (_, remittanceInfo) => {
    const transaction = {
      ...bookedCardTransaction,
      remittanceInformationUnstructured: remittanceInfo,
    } as Transaction;
    const normalized = SwedbankHabaLV22.normalizeTransaction(transaction, true);

    expect(normalized?.bookingDate).toEqual('2024-10-29');
    expect(normalized?.date).toEqual('2024-10-29');
  });

  const pendingCardTransaction = {
    transactionId: '2024102900000000-1',
    valueDate: '2024-10-29',
    transactionAmount: {
      amount: '-22.99',
      currency: 'EUR',
    },
    remittanceInformationUnstructured:
      'PIRKUMS 424242******4242 28.10.24 13:37 22.99 EUR (111111) SOME CREDITOR NAME',
  };

  it('extracts pending card transaction creditor name', () => {
    expect(
      SwedbankHabaLV22.normalizeTransaction(pendingCardTransaction, false)
        ?.payeeName,
    ).toEqual('Some Creditor Name');
  });

  describe('pending interest-free credit card purchase', () => {
    const remittanceInformationUnstructured =
      'Bez procentiem līdz 10.01.2025; PIRKUMS 424242******4242 28.10.2024 22.99 EUR (111111) SOME CREDITOR NAME';

    it('extracts creditor name and purchase date', () => {
      const normalized = SwedbankHabaLV22.normalizeTransaction(
        { ...pendingCardTransaction, remittanceInformationUnstructured },
        false,
      );

      expect(normalized?.payeeName).toEqual('Some Creditor Name');
      expect(normalized?.date).toEqual('2024-10-28');
      expect(normalized?.notes).toEqual(remittanceInformationUnstructured);
    });

    it('prefers the creditor name sent by the bank', () => {
      expect(
        SwedbankHabaLV22.normalizeTransaction(
          {
            ...pendingCardTransaction,
            creditorName: 'OTHER CREDITOR NAME',
            remittanceInformationUnstructured,
          },
          false,
        )?.payeeName,
      ).toEqual('Other Creditor Name');
    });
  });

  it('extracts pending foreign currency card transaction creditor name', () => {
    expect(
      SwedbankHabaLV22.normalizeTransaction(
        {
          ...pendingCardTransaction,
          remittanceInformationUnstructured:
            'PIRKUMS 424242******4242 28.10.24 13:37 10.24 USD VALŪTAS KURSS 1.084746, KONVERTĀCIJAS MAKSA 0.19 EUR (111111) SOME CREDITOR NAME',
        },
        false,
      )?.payeeName,
    ).toEqual('Some Creditor Name');
  });

  it('ignores card text that is not at the start of a segment', () => {
    const normalized = SwedbankHabaLV22.normalizeTransaction(
      {
        ...pendingCardTransaction,
        remittanceInformationUnstructured:
          'Refund for PIRKUMS 424242******4242 28.10.2024 22.99 EUR (111111) SOME CREDITOR NAME',
      },
      false,
    );

    expect(normalized?.date).toEqual('2024-10-29');
    expect(normalized?.payeeName).not.toEqual('Some Creditor Name');
  });
});
