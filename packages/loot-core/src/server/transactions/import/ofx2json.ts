// @ts-strict-ignore
import { parseStringPromise } from 'xml2js';

import { dayFromDate } from '#shared/months';

import { createAccountHint } from './account-hint';
import type { ImportAccountHint } from './account-hint';

type OFXTransaction = {
  amount: string;
  fitId: string;
  name: string;
  date: string;
  memo: string;
  type: string;
};

type OFXParseResult = {
  headers: Record<string, unknown>;
  transactions: OFXTransaction[];
  account: ImportAccountHint | null;
};

function sgml2Xml(sgml) {
  return sgml
    .replace(/&/g, '&#038;') // Replace ampersands
    .replace(/&amp;/g, '&#038;')
    .replace(/>\s+</g, '><') // remove whitespace inbetween tag close/open
    .replace(/\s+</g, '<') // remove whitespace before a close tag
    .replace(/>\s+/g, '>') // remove whitespace after a close tag
    .replace(/\.(?=[^<>]*>)/g, '') // Remove dots in tag names
    .replace(/<(\w+?)>([^<]+)/g, '<$1>$2</<added>$1>') // Add a new end-tags for the ofx elements
    .replace(/<\/<added>(\w+?)>(<\/\1>)?/g, '</$1>'); // Remove duplicate end-tags
}

export function html2Plain(value) {
  return value
    ?.replace(/&lt;/g, '<') // lessthan
    .replace(/&gt;/g, '>') // greaterthan
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/(&amp;|&#038;)/g, '&'); // ampersands
}

async function parseXml(content) {
  return await parseStringPromise(content, {
    explicitArray: false,
    trim: true,
  });
}

function getStmtTrn(data) {
  const ofx = data?.['OFX'];
  if (ofx?.['CREDITCARDMSGSRSV1'] != null) {
    return getCcStmtTrn(ofx);
  } else if (ofx?.['INVSTMTMSGSRSV1'] != null) {
    return getInvStmtTrn(ofx);
  } else {
    return getBankStmtTrn(ofx);
  }
}

function getBankStmtTrn(ofx) {
  // Somes values could be an array or a single object.
  // xml2js serializes single item to an object and multiple to an array.
  const msg = ofx?.['BANKMSGSRSV1'];
  const stmtTrnRs = getAsArray(msg?.['STMTTRNRS']);
  const result = stmtTrnRs.flatMap(s => {
    const stmtRs = s?.['STMTRS'];
    const tranList = stmtRs?.['BANKTRANLIST'];
    const stmtTrn = tranList?.['STMTTRN'];
    return getAsArray(stmtTrn);
  });
  return result;
}

function getCcStmtTrn(ofx) {
  // Some values could be an array or a single object.
  // xml2js serializes single item to an object and multiple to an array.
  const msg = ofx?.['CREDITCARDMSGSRSV1'];
  const stmtTrnRs = getAsArray(msg?.['CCSTMTTRNRS']);
  const result = stmtTrnRs.flatMap(s => {
    const stmtRs = s?.['CCSTMTRS'];
    const tranList = stmtRs?.['BANKTRANLIST'];
    const stmtTrn = tranList?.['STMTTRN'];
    return getAsArray(stmtTrn);
  });
  return result;
}

function getInvStmtTrn(ofx) {
  // Somes values could be an array or a single object.
  // xml2js serializes single item to an object and multiple to an array.
  const msg = ofx?.['INVSTMTMSGSRSV1'];
  const stmtTrnRs = getAsArray(msg?.['INVSTMTTRNRS']);
  const result = stmtTrnRs.flatMap(s => {
    const stmtRs = s?.['INVSTMTRS'];
    const tranList = stmtRs?.['INVTRANLIST'];
    // A statement with a single cash transaction has one INVBANKTRAN object,
    // not an array.
    return getAsArray(tranList?.['INVBANKTRAN']).flatMap(t =>
      getAsArray(t?.['STMTTRN']),
    );
  });
  return result;
}

// Only the first statement's account is used; files that contain several
// statements are not matched against more than one account.
function getAccountHint(data): ImportAccountHint | null {
  const ofx = data?.['OFX'];
  const first = value => getAsArray(value)[0];

  const bankAcct = first(ofx?.['BANKMSGSRSV1']?.['STMTTRNRS'])?.['STMTRS']?.[
    'BANKACCTFROM'
  ];
  if (bankAcct) {
    return createAccountHint('ofx', bankAcct['BANKID'], bankAcct['ACCTID']);
  }

  const ccAcct = first(ofx?.['CREDITCARDMSGSRSV1']?.['CCSTMTTRNRS'])?.[
    'CCSTMTRS'
  ]?.['CCACCTFROM'];
  if (ccAcct) {
    return createAccountHint('ofx', '', ccAcct['ACCTID']);
  }

  const invAcct = first(ofx?.['INVSTMTMSGSRSV1']?.['INVSTMTTRNRS'])?.[
    'INVSTMTRS'
  ]?.['INVACCTFROM'];
  if (invAcct) {
    return createAccountHint('ofx', invAcct['BROKERID'], invAcct['ACCTID']);
  }

  return null;
}

function getAsArray(value) {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function mapOfxTransaction(stmtTrn): OFXTransaction {
  // YYYYMMDDHHMMSS format. We just need the date.
  const dtPosted = stmtTrn['DTPOSTED'];
  const transactionDate = dtPosted
    ? new Date(
        Number(dtPosted.substring(0, 4)), // year
        Number(dtPosted.substring(4, 6)) - 1, // month (zero-based index)
        Number(dtPosted.substring(6, 8)), // date
      )
    : null;

  return {
    amount: stmtTrn['TRNAMT'],
    type: stmtTrn['TRNTYPE'],
    fitId: stmtTrn['FITID'],
    date: dayFromDate(transactionDate),
    name: html2Plain(stmtTrn['NAME']),
    memo: html2Plain(stmtTrn['MEMO']),
  };
}

function decodeOfxBytes(bytes: Uint8Array): string {
  // OFX headers are always ASCII. Peek at the header section to detect
  // the declared encoding before decoding the full content.
  const headerPreview = new TextDecoder('latin1').decode(
    bytes.subarray(0, 2048),
  );

  const encodingMatch = headerPreview.match(/^ENCODING:(.+)/m);
  const charsetMatch = headerPreview.match(/^CHARSET:(.+)/m);

  const encoding = encodingMatch?.[1]?.trim().toUpperCase();
  const charset = charsetMatch?.[1]?.trim().toUpperCase();

  if (encoding === 'UTF-8') {
    return new TextDecoder('utf-8').decode(bytes);
  }

  // ENCODING:USASCII — use CHARSET to pick the right code page
  if (charset === '8859-1') {
    return new TextDecoder('iso-8859-1').decode(bytes);
  }
  if (charset === '1252') {
    return new TextDecoder('windows-1252').decode(bytes);
  }

  // Default: UTF-8 (ASCII is a subset; modern default)
  return new TextDecoder('utf-8').decode(bytes);
}

export async function ofx2json(
  ofx: string | Uint8Array,
): Promise<OFXParseResult> {
  const ofxString = typeof ofx === 'string' ? ofx : decodeOfxBytes(ofx);

  // firstly, split into the header attributes and the footer sgml
  const contents = ofxString.split(/<OFX\s?>/, 2);

  // firstly, parse the headers
  const headerString = contents[0].split(/\r?\n/);
  const headers = {};
  headerString.forEach(attrs => {
    if (attrs) {
      const headAttr = attrs.split(/:/, 2);
      headers[headAttr[0]] = headAttr[1];
    }
  });

  // make the SGML and the XML
  const content = `<OFX>${contents[1]}`;

  // Parse the XML/SGML portion of the file into an object
  // Try as XML first, and if that fails do the SGML->XML mangling
  let dataParsed = null;
  try {
    dataParsed = await parseXml(content);
  } catch {
    const sanitized = sgml2Xml(content);
    dataParsed = await parseXml(sanitized);
  }

  return {
    headers,
    transactions: getStmtTrn(dataParsed).map(mapOfxTransaction),
    account: getAccountHint(dataParsed),
  };
}
