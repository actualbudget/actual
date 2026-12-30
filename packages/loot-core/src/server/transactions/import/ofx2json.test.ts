import { html2Plain, ofx2json } from './ofx2json';

describe('html2Plain', () => {
  test('regular text works', async () => {
    expect(html2Plain('Hello, world!')).toBe('Hello, world!');
    expect(html2Plain('Hello, <b>world</b>!')).toBe('Hello, <b>world</b>!');
  });

  test('brackets are unescaped', async () => {
    expect(html2Plain('Hello, &lt;world&gt;!')).toBe('Hello, <world>!');
  });
  test('apostrophes are unescaped', async () => {
    expect(html2Plain('Hello, &#39;world&#39;!')).toBe("Hello, 'world'!");
  });
  test('quotes are unescaped', async () => {
    expect(html2Plain('Hello, &quot;world&quot;!')).toBe('Hello, "world"!');
  });
  test('ampersands are unescaped', async () => {
    expect(html2Plain('Hello, &amp;world&amp;!')).toBe('Hello, &world&!');
    expect(html2Plain('Hello, &#038;world&#038;!')).toBe('Hello, &world&!');
  });
  test('no double unescaping with other entities', async () => {
    expect(html2Plain('Hello, &amp;#038;world&amp;#038;!')).toBe(
      'Hello, &#038;world&#038;!',
    );
    expect(html2Plain('Hello, &#038;amp;world&#038;amp;!')).toBe(
      'Hello, &amp;world&amp;!',
    );
    expect(html2Plain('Hello, &amp;quot;world&amp;quot;!')).toBe(
      'Hello, &quot;world&quot;!',
    );
  });
});

describe('ofx2json investment statements', () => {
  const investmentOfx = (cashTransactions: string[]) =>
    [
      'OFXHEADER:100',
      'DATA:OFXSGML',
      'VERSION:102',
      'ENCODING:USASCII',
      'CHARSET:1252',
      '',
      '<OFX><INVSTMTMSGSRSV1><INVSTMTTRNRS><TRNUID>0<INVSTMTRS><DTASOF>20260301<CURDEF>USD<INVTRANLIST><DTSTART>20260201<DTEND>20260301',
      ...cashTransactions.map(
        (trn, i) =>
          `<INVBANKTRAN><STMTTRN><TRNTYPE>${trn}<DTPOSTED>2026020${i + 1}120000<TRNAMT>${i + 1}0.00<FITID>fit-${i}<NAME>Cash ${i}</STMTTRN><SUBACCTFUND>CASH</INVBANKTRAN>`,
      ),
      '</INVTRANLIST></INVSTMTRS></INVSTMTTRNRS></INVSTMTMSGSRSV1></OFX>',
    ].join('\n');

  test('reads a statement with a single cash transaction', async () => {
    const { transactions } = await ofx2json(investmentOfx(['CREDIT']));
    expect(transactions).toMatchObject([
      { amount: '10.00', fitId: 'fit-0', name: 'Cash 0', date: '2026-02-01' },
    ]);
  });

  test('reads a statement with several cash transactions', async () => {
    const { transactions } = await ofx2json(investmentOfx(['CREDIT', 'DEBIT']));
    expect(transactions.map(t => t.fitId)).toEqual(['fit-0', 'fit-1']);
  });
});

describe('ofx2json empty elements', () => {
  const bankOfx = (acctType: string, memo: string) =>
    [
      'OFXHEADER:100',
      'DATA:OFXSGML',
      'VERSION:102',
      'ENCODING:USASCII',
      'CHARSET:1252',
      '',
      '<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS>',
      `<BANKACCTFROM><BANKID>1<ACCTID>2<ACCTTYPE>${acctType}</BANKACCTFROM>`,
      '<BANKTRANLIST>',
      `<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261220<TRNAMT>-1.00<FITID>1<MEMO>${memo}`,
      '<NAME>First</STMTTRN>',
      '<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261221<TRNAMT>-2.00<FITID>2<MEMO>Second memo',
      '<NAME>Second</STMTTRN>',
      '</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>',
    ].join('\n');

  test.each([
    ['an empty memo', 'CHECKING', ''],
    ['an empty account type', '', 'First memo'],
  ])('reads a statement with %s', async (_, acctType, memo) => {
    const { transactions } = await ofx2json(bankOfx(acctType, memo));
    expect(transactions).toMatchObject([
      { amount: '-1.00', name: 'First', memo },
      { amount: '-2.00', name: 'Second', memo: 'Second memo' },
    ]);
  });
});

describe('ofx2json encodings', () => {
  const sgmlHeader = (charset: string, encoding = 'USASCII') =>
    `OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\nENCODING:${encoding}\nCHARSET:${charset}\n\n`;
  const xmlHeader = (encoding: string) =>
    `<?xml version="1.0" encoding="${encoding}"?>\n<?OFX OFXHEADER="200" VERSION="211"?>\n`;

  async function readPayee(header: string, payee: Buffer) {
    const { transactions } = await ofx2json(
      Buffer.concat([
        Buffer.from(
          `${header}<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST><STMTTRN><NAME>`,
        ),
        payee,
        Buffer.from(
          '</NAME></STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>',
        ),
      ]),
    );
    return transactions[0].name;
  }

  test.each([
    [sgmlHeader('1250'), 'af61626b6120a3f3649f', 'Żabka Łódź'],
    [sgmlHeader('1251'), 'cce0e3e0e7e8ed', 'Магазин'],
    [sgmlHeader('WINDOWS-1251'), 'cce0e3e0e7e8ed', 'Магазин'],
    [sgmlHeader('cp1251'), 'cce0e3e0e7e8ed', 'Магазин'],
    [sgmlHeader('1252'), '436166e9', 'Café'],
    [sgmlHeader('8859-1'), '436166e9', 'Café'],
    [sgmlHeader('ISO-8859-1'), '436166e9', 'Café'],
    [sgmlHeader('8859-2'), 'a3b16b61', 'Łąka'],
    [xmlHeader('windows-1251'), 'cce0e3e0e7e8ed', 'Магазин'],
    [xmlHeader('windows-1252'), '436166e9', 'Café'],
    [xmlHeader('ISO-8859-1'), '436166e9', 'Café'],
  ])('decodes the declared code page: %j', async (header, bytes, payee) => {
    expect(await readPayee(header, Buffer.from(bytes, 'hex'))).toBe(payee);
  });

  test.each([
    sgmlHeader('NONE', 'UTF-8'),
    sgmlHeader('NONE'),
    sgmlHeader('1251'),
    '\uFEFF' + sgmlHeader('1251'),
    xmlHeader('UTF-8'),
    xmlHeader('windows-1251'),
    '\uFEFF' + xmlHeader('windows-1251'),
  ])('keeps reading UTF-8 files as UTF-8: %j', async header => {
    expect(await readPayee(header, Buffer.from('Магазин'))).toBe('Магазин');
  });

  test.each([
    sgmlHeader('NONE'),
    sgmlHeader('not-a-charset'),
    sgmlHeader('CSUNICODE', 'UNICODE'),
    xmlHeader('not-a-charset'),
    xmlHeader('utf-16'),
  ])('falls back to UTF-8 for unusable labels: %j', async header => {
    expect(await readPayee(header, Buffer.from('436166e9', 'hex'))).toBe(
      'Caf\uFFFD',
    );
  });
});
