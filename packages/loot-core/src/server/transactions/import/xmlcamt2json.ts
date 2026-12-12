// @ts-strict-ignore
import { parseStringPromise } from 'xml2js';

import { createAccountHint } from './account-hint';
import type { ImportAccountHint } from './account-hint';

type DateRef = { DtTm: string } | { Dt: string };
type Amt = { _: string };

type Ntry = {
  AcctSvcrRef?: string;
  Amt?: Amt;
  CdtDbtInd: 'CRDT' | 'DBIT';
  ValDt?: DateRef;
  BookgDt?: DateRef;
  NtryDtls?: NtryDtls;
  AddtlNtryInf?: string;
  NtryRef?: string;
};

type NtryDtls = {
  TxDtls: TxDtls | TxDtls[];
};

type TxDtls = {
  RltdPties?: {
    Cdtr: {
      Nm: string;
    };
    Dbtr: {
      Nm: string;
    };
  };
  RmtInf?: {
    Ustrd: string | string[];
  };
};

type TransactionCAMT = {
  amount: number;
  date: string;
  payee_name: string | null;
  imported_payee: string | null;
  notes: string | null;
  imported_id?: string;
};

function findKeys(obj: object, key: string): unknown[] {
  let result = [];
  for (const i in obj) {
    if (!obj.hasOwnProperty(i)) continue;
    if (i === key) {
      if (Array.isArray(obj[i])) {
        result = result.concat(obj[i]);
      } else {
        result.push(obj[i]);
      }
    }
    if (typeof obj[i] === 'object') {
      result = result.concat(findKeys(obj[i], key));
    }
  }
  return result;
}

function getPayeeNameFromTxDtls(
  TxDtls: TxDtls,
  isDebit: boolean,
): string | null {
  if (TxDtls?.RltdPties) {
    const key = isDebit ? TxDtls.RltdPties.Cdtr : TxDtls.RltdPties.Dbtr;
    const Nm = findKeys(key, 'Nm');
    return Nm.length > 0 ? (Nm[0] as string) : null;
  }
  return null;
}

function getNotesFromTxDtls(TxDtls: TxDtls): string | null {
  if (TxDtls?.RmtInf) {
    const Ustrd = TxDtls.RmtInf.Ustrd;
    return Array.isArray(Ustrd) ? Ustrd.join(' ') : Ustrd;
  }
  return null;
}

function convertToNumberOrNull(value: string): number | null {
  const number = Number(value);
  return isNaN(number) ? null : number;
}

// A missing amount stays missing: `-null` would be -0 and import as 0.00.
function signedAmount(amount: number | null, isDebit: boolean): number | null {
  if (amount == null) return null;
  return isDebit ? -amount : amount;
}

function getTxDtlsAmount(TxDtls: TxDtls): number | null {
  const Amt = findKeys(TxDtls, 'Amt') as Amt[];
  return Amt.length > 0 ? convertToNumberOrNull(Amt[0]._) : null;
}

function getDtOrDtTm(Date: DateRef | null): string | null {
  if (!Date) {
    return null;
  }
  if ('DtTm' in Date) {
    return Date.DtTm.slice(0, 10);
  }
  return Date?.Dt;
}

function decodeXmlContent(content: Uint8Array): string {
  const utf8Decoder = new TextDecoder('utf-8');

  // The XML declaration (up to the first `>`) is ASCII, so it can be
  // inspected to find the declared encoding before decoding the rest of
  // the document. Decoding the header as latin1 keeps the raw byte
  // values, which is correct for the ASCII-only declaration.
  const header = new TextDecoder('latin1').decode(content.subarray(0, 500));
  const match = header.match(/encoding\s*=\s*["']([^"']+)["']/i);
  const declaredEncoding = match?.[1];

  if (declaredEncoding && !/^utf-?8$/i.test(declaredEncoding)) {
    try {
      return new TextDecoder(declaredEncoding).decode(content);
    } catch {
      // Unsupported or unknown encoding label; fall back to UTF-8.
    }
  }

  return utf8Decoder.decode(content);
}

type AcctId = { IBAN?: string; Othr?: { Id?: string } | { Id?: string }[] };

// Only the first statement's account is used.
function getAccountHint(data: object): ImportAccountHint | null {
  const [acct] = findKeys(data, 'Acct') as { Id?: AcctId }[];
  const id = acct?.Id;
  if (!id) {
    return null;
  }
  const other = Array.isArray(id.Othr) ? id.Othr[0] : id.Othr;
  return createAccountHint('camt', id.IBAN ?? other?.Id);
}

export async function xmlCAMT2json(
  content: string | Uint8Array,
): Promise<TransactionCAMT[]> {
  return (await xmlCAMT2jsonWithAccount(content)).transactions;
}

export async function xmlCAMT2jsonWithAccount(
  content: string | Uint8Array,
): Promise<{
  transactions: TransactionCAMT[];
  account: ImportAccountHint | null;
}> {
  const data = await parseStringPromise(
    content instanceof Uint8Array ? decodeXmlContent(content) : content,
    { explicitArray: false },
  );
  const entries = findKeys(data, 'Ntry') as Ntry[];

  const transactions: TransactionCAMT[] = [];

  for (const entry of entries) {
    /*
      For (camt.052/054) could filter on entry.Sts= BOOK or PDNG, currently importing all entries
    */

    const id = entry.AcctSvcrRef;

    const amount = convertToNumberOrNull(entry.Amt?._);
    const isDebit = entry.CdtDbtInd === 'DBIT';

    const date = getDtOrDtTm(entry.ValDt) || getDtOrDtTm(entry.BookgDt);

    // A batch entry is only split when every detail carries its own amount.
    // Otherwise it is imported as one transaction with the entry amount, so
    // details without an amount don't drop part of the entry total.
    const batchDetails = Array.isArray(entry.NtryDtls?.TxDtls)
      ? entry.NtryDtls.TxDtls
      : null;
    const hasAllDetailAmounts =
      batchDetails?.every(TxDtls => getTxDtlsAmount(TxDtls) != null) ?? false;

    if (batchDetails && hasAllDetailAmounts) {
      // we add subtransactions as normal transactions as importing split with subtransactions is not supported
      // amount, and payee_name are not processed correctly for subtransaction.
      batchDetails.forEach((TxDtls: TxDtls) => {
        const subPayee = getPayeeNameFromTxDtls(TxDtls, isDebit);
        const subNotes = getNotesFromTxDtls(TxDtls);
        transactions.push({
          amount: signedAmount(getTxDtlsAmount(TxDtls), isDebit),
          date,
          payee_name: subPayee,
          imported_payee: subPayee,
          notes: subNotes,
        });
      });
    } else {
      const TxDtls = batchDetails ? undefined : entry.NtryDtls?.TxDtls;
      let payee_name: string | null;
      let notes: string | null;
      payee_name = getPayeeNameFromTxDtls(TxDtls as TxDtls, isDebit);
      if (!payee_name && entry.AddtlNtryInf) {
        payee_name = entry.AddtlNtryInf;
      }
      notes = getNotesFromTxDtls(TxDtls as TxDtls);
      if (!notes && entry.AddtlNtryInf && entry.AddtlNtryInf !== payee_name) {
        notes = entry.AddtlNtryInf;
      }
      if (!payee_name && !notes && entry.NtryRef) {
        notes = entry.NtryRef;
      }
      if (payee_name && notes && payee_name.includes(notes)) {
        notes = null;
      }

      const transaction: TransactionCAMT = {
        amount: signedAmount(amount, isDebit),
        date,
        payee_name,
        imported_payee: payee_name,
        notes,
      };
      if (id) {
        transaction.imported_id = id;
      }
      transactions.push(transaction);
    }
  }
  return {
    transactions: transactions.filter(
      trans => trans.date != null && trans.amount != null,
    ),
    account: getAccountHint(data),
  };
}
