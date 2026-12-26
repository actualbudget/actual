import {
  findPeaSecurityByPayeeId,
  findPeaSecurityByTicker,
  parsePeaConfig,
  parsePeaSecurities,
  serializePeaSecurities,
} from './config';
import type { PeaSecurity } from './config';

function errorCodes(raw: string | null | undefined): string[] {
  const result = parsePeaSecurities(raw);
  if (result.ok) {
    return [];
  }
  return result.errors.map(error => error.code);
}

const securities: PeaSecurity[] = [
  { payeeId: 'payee-aaa', ticker: 'AAA.PA', isin: 'FR0000000001' },
  { payeeId: 'payee-bbb', ticker: 'BBB.PA', isin: null },
];

describe('parsePeaSecurities', () => {
  test('parses a complete mapping', () => {
    expect(
      parsePeaSecurities(
        JSON.stringify({
          version: 1,
          securities: [
            { payeeId: 'payee-aaa', ticker: 'AAA.PA', isin: 'FR0000000001' },
            { payeeId: 'payee-bbb', ticker: 'BBB.PA' },
          ],
        }),
      ),
    ).toEqual({ ok: true, securities });
  });

  test('parses a minimal mapping and normalises case', () => {
    expect(
      parsePeaSecurities(
        '{"version":1,"securities":[{"payeeId":" p1 ","ticker":" aaa.pa ","isin":"fr0000000001"}]}',
      ),
    ).toEqual({
      ok: true,
      securities: [{ payeeId: 'p1', ticker: 'AAA.PA', isin: 'FR0000000001' }],
    });
  });

  test('treats unset and blank preferences as no securities', () => {
    expect(parsePeaSecurities(null)).toEqual({ ok: true, securities: [] });
    expect(parsePeaSecurities(undefined)).toEqual({
      ok: true,
      securities: [],
    });
    expect(parsePeaSecurities('  ')).toEqual({ ok: true, securities: [] });
    expect(parsePeaSecurities('{"version":1,"securities":[]}')).toEqual({
      ok: true,
      securities: [],
    });
  });

  test('rejects invalid JSON', () => {
    expect(errorCodes('{not json')).toEqual(['invalid-json']);
  });

  test('rejects invalid shapes', () => {
    expect(errorCodes('[]')).toEqual(['invalid-shape']);
    expect(errorCodes('{"securities":[]}')).toEqual(['invalid-shape']);
    expect(errorCodes('{"version":1}')).toEqual(['invalid-shape']);
    expect(errorCodes('{"version":1,"securities":{}}')).toEqual([
      'invalid-shape',
    ]);
    expect(errorCodes('{"version":1,"securities":["AAA.PA"]}')).toEqual([
      'invalid-shape',
    ]);
  });

  test('rejects unknown versions', () => {
    expect(errorCodes('{"version":2,"securities":[]}')).toEqual([
      'unsupported-version',
    ]);
    expect(errorCodes('{"version":"1","securities":[]}')).toEqual([
      'unsupported-version',
    ]);
  });

  test('requires payeeId and ticker', () => {
    expect(
      errorCodes('{"version":1,"securities":[{"ticker":"AAA.PA"}]}'),
    ).toEqual(['missing-payee-id']);
    expect(errorCodes('{"version":1,"securities":[{"payeeId":"p1"}]}')).toEqual(
      ['missing-ticker'],
    );
    expect(
      errorCodes('{"version":1,"securities":[{"payeeId":" ","ticker":" "}]}'),
    ).toEqual(['missing-payee-id', 'missing-ticker']);
  });

  test('validates the ticker format', () => {
    expect(
      parsePeaSecurities(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":"^GSPC"},{"payeeId":"p2","ticker":"BRK-B"}]}',
      ).ok,
    ).toBe(true);
    expect(
      errorCodes(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":"AA A.PA"}]}',
      ),
    ).toEqual(['invalid-ticker']);
    expect(
      errorCodes(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":"AAA_PA"}]}',
      ),
    ).toEqual(['invalid-ticker']);
    expect(
      errorCodes(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":".PA"}]}',
      ),
    ).toEqual(['invalid-ticker']);
  });

  test('validates the ISIN format when present', () => {
    expect(
      errorCodes(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":"AAA.PA","isin":"FR000000001"}]}',
      ),
    ).toEqual(['invalid-isin']);
    expect(
      errorCodes(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":"AAA.PA","isin":"F10000000001"}]}',
      ),
    ).toEqual(['invalid-isin']);
    expect(
      parsePeaSecurities(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":"AAA.PA","isin":""}]}',
      ),
    ).toEqual({
      ok: true,
      securities: [{ payeeId: 'p1', ticker: 'AAA.PA', isin: null }],
    });
  });

  test('rejects duplicate payees and tickers', () => {
    expect(
      errorCodes(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":"AAA.PA"},{"payeeId":"p1","ticker":"BBB.PA"}]}',
      ),
    ).toEqual(['duplicate-payee']);
    expect(
      errorCodes(
        '{"version":1,"securities":[{"payeeId":"p1","ticker":"AAA.PA"},{"payeeId":"p2","ticker":"aaa.pa"}]}',
      ),
    ).toEqual(['duplicate-ticker']);
  });

  test('accumulates errors across entries', () => {
    expect(
      errorCodes(
        '{"version":1,"securities":[{"ticker":"AAA.PA"},{"payeeId":"p2","ticker":"bad ticker","isin":"nope"}]}',
      ),
    ).toEqual(['missing-payee-id', 'invalid-ticker', 'invalid-isin']);
  });
});

describe('serializePeaSecurities', () => {
  test('serialises with a fixed key order, omitting null ISINs', () => {
    expect(serializePeaSecurities(securities)).toBe(
      '{"version":1,"securities":[{"payeeId":"payee-aaa","ticker":"AAA.PA","isin":"FR0000000001"},{"payeeId":"payee-bbb","ticker":"BBB.PA"}]}',
    );
  });

  test('round-trips through parsePeaSecurities', () => {
    const serialized = serializePeaSecurities(securities);
    expect(parsePeaSecurities(serialized)).toEqual({
      ok: true,
      securities,
    });
    const reparsed = parsePeaSecurities(serialized);
    if (!reparsed.ok) {
      throw new Error('expected round-trip parse to succeed');
    }
    expect(serializePeaSecurities(reparsed.securities)).toBe(serialized);
  });
});

describe('parsePeaConfig', () => {
  test('parses a complete configuration', () => {
    expect(
      parsePeaConfig({
        accountId: ' account-1 ',
        securities: serializePeaSecurities(securities),
        quotesUrl: ' https://quotes.example.com/proxy ',
      }),
    ).toEqual({
      ok: true,
      config: {
        accountId: 'account-1',
        securities,
        quotesUrl: 'https://quotes.example.com/proxy',
      },
    });
  });

  test('treats unset and blank values as not configured', () => {
    expect(parsePeaConfig({})).toEqual({
      ok: true,
      config: { accountId: null, securities: [], quotesUrl: null },
    });
    expect(
      parsePeaConfig({ accountId: ' ', securities: null, quotesUrl: '' }),
    ).toEqual({
      ok: true,
      config: { accountId: null, securities: [], quotesUrl: null },
    });
  });

  test('accepts http and https quotes URLs', () => {
    expect(
      parsePeaConfig({ quotesUrl: 'http://localhost:8080/quotes' }).ok,
    ).toBe(true);
    expect(parsePeaConfig({ quotesUrl: 'https://quotes.example.com' }).ok).toBe(
      true,
    );
  });

  test('rejects invalid quotes URLs', () => {
    for (const quotesUrl of ['not a url', 'ftp://example.com', 'example.com']) {
      expect(parsePeaConfig({ quotesUrl })).toEqual({
        ok: false,
        config: { accountId: null, securities: [], quotesUrl: null },
        errors: [{ code: 'invalid-quotes-url', detail: quotesUrl }],
      });
    }
  });

  test('accumulates errors and keeps the valid parts', () => {
    const result = parsePeaConfig({
      accountId: 'account-1',
      securities: '{not json',
      quotesUrl: 'not a url',
    });
    expect(result).toEqual({
      ok: false,
      config: { accountId: 'account-1', securities: [], quotesUrl: null },
      errors: [
        { code: 'invalid-json' },
        { code: 'invalid-quotes-url', detail: 'not a url' },
      ],
    });
  });
});

describe('security lookups', () => {
  test('finds by payeeId and by ticker', () => {
    expect(findPeaSecurityByPayeeId(securities, 'payee-bbb')).toEqual(
      securities[1],
    );
    expect(findPeaSecurityByPayeeId(securities, 'unknown')).toBeNull();
    expect(findPeaSecurityByTicker(securities, ' aaa.pa ')).toEqual(
      securities[0],
    );
    expect(findPeaSecurityByTicker(securities, 'CCC.PA')).toBeNull();
  });
});
