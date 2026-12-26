import { parsePeaTags } from './parse-tags';

function errorCodes(notes: string | null, amount: number): string[] {
  const result = parsePeaTags(notes, amount);
  if (result.ok) {
    return [];
  }
  return result.errors.map(error => error.code);
}

describe('parsePeaTags', () => {
  test('parses a buy with fees', () => {
    expect(
      parsePeaTags('#achat #qte:10 #cours:100.00 #frais:1.99', -100199),
    ).toEqual({
      ok: true,
      operation: { type: 'achat', quantity: 10, price: 100, fees: 1.99 },
    });
  });

  test('parses a sell without fees, defaulting fees to 0', () => {
    expect(parsePeaTags('#vente #qte:10 #cours:100', 100000)).toEqual({
      ok: true,
      operation: { type: 'vente', quantity: 10, price: 100, fees: 0 },
    });
  });

  test('accepts comma decimals', () => {
    expect(
      parsePeaTags('#achat #qte:2,5 #cours:10,40 #frais:0,99', -2699),
    ).toEqual({
      ok: true,
      operation: { type: 'achat', quantity: 2.5, price: 10.4, fees: 0.99 },
    });
  });

  test('parses cash operations and ignores free-form tags', () => {
    expect(parsePeaTags('virement #versement #perso', 50000)).toEqual({
      ok: true,
      operation: { type: 'versement', quantity: null, price: null, fees: 0 },
    });
    expect(parsePeaTags('#retrait', -50000).ok).toBe(true);
    expect(parsePeaTags('#dividende', 1234).ok).toBe(true);
  });

  test('rejects a missing operation', () => {
    expect(errorCodes('#qte:10 #cours:100', -100000)).toEqual([
      'missing-operation',
    ]);
    expect(errorCodes(null, -100000)).toEqual(['missing-operation']);
    expect(errorCodes('plain notes', 100)).toEqual(['missing-operation']);
  });

  test('rejects multiple operations, including a repeated one', () => {
    expect(errorCodes('#achat #vente #qte:1 #cours:10', -1000)).toEqual([
      'multiple-operations',
    ]);
    expect(errorCodes('#achat #achat #qte:1 #cours:10', -1000)).toEqual([
      'multiple-operations',
    ]);
  });

  test('rejects a duplicated structured tag', () => {
    expect(errorCodes('#achat #qte:10 #qte:10 #cours:100', -100000)).toEqual([
      'duplicate-tag',
    ]);
  });

  test('rejects a trade missing quantity or price', () => {
    expect(errorCodes('#achat #cours:100', -100000)).toEqual([
      'missing-quantity',
    ]);
    expect(errorCodes('#vente #qte:10', 100000)).toEqual(['missing-price']);
  });

  test('rejects quantity or price on a cash operation', () => {
    expect(errorCodes('#dividende #qte:10', 1000)).toEqual(['forbidden-tag']);
    expect(errorCodes('#versement #cours:100', 1000)).toEqual([
      'forbidden-tag',
    ]);
  });

  test('rejects invalid numbers', () => {
    expect(errorCodes('#achat #qte:dix #cours:100', -100000)).toEqual([
      'invalid-number',
    ]);
    expect(errorCodes('#achat #qte:10 #cours:1.2.3', -100000)).toEqual([
      'invalid-number',
    ]);
    expect(errorCodes('#achat #qte:10 #cours:100 #frais:', -100000)).toEqual([
      'invalid-number',
    ]);
  });

  test('rejects non-positive quantity or price and negative fees', () => {
    expect(errorCodes('#achat #qte:0 #cours:100', -100000)).toContain(
      'non-positive-quantity',
    );
    expect(errorCodes('#achat #qte:-10 #cours:100', -100000)).toContain(
      'non-positive-quantity',
    );
    expect(errorCodes('#achat #qte:10 #cours:0', -100000)).toContain(
      'non-positive-price',
    );
    expect(errorCodes('#achat #qte:10 #cours:100 #frais:-1', -99900)).toEqual([
      'negative-fees',
    ]);
  });

  test('rejects sign mismatches', () => {
    expect(errorCodes('#achat #qte:10 #cours:100', 100000)).toContain(
      'sign-mismatch',
    );
    expect(errorCodes('#vente #qte:10 #cours:100', -100000)).toContain(
      'sign-mismatch',
    );
    expect(errorCodes('#versement', -50000)).toEqual(['sign-mismatch']);
    expect(errorCodes('#retrait', 50000)).toEqual(['sign-mismatch']);
    expect(errorCodes('#dividende', -100)).toEqual(['sign-mismatch']);
    expect(errorCodes('#versement', 0)).toEqual(['sign-mismatch']);
  });

  test('accepts an amount within the coherence tolerance', () => {
    // 1 * 10.00 = 10.00 EUR; tolerance is max(0.02, 0.1%) = 0.02 EUR.
    expect(parsePeaTags('#achat #qte:1 #cours:10', -1002).ok).toBe(true);
    // Tolerance is 0.1% of the amount: 99.90 EUR here.
    expect(
      parsePeaTags('#achat #qte:1000 #cours:100', -10000000 + 9990).ok,
    ).toBe(true);
  });

  test('rejects an amount beyond the coherence tolerance', () => {
    expect(errorCodes('#achat #qte:1 #cours:10', -1003)).toEqual([
      'amount-mismatch',
    ]);
    expect(errorCodes('#vente #qte:10 #cours:100 #frais:5', 100000)).toEqual([
      'amount-mismatch',
    ]);
    expect(errorCodes('#achat #qte:1000 #cours:100', -10000000 + 9991)).toEqual(
      ['amount-mismatch'],
    );
  });
});
