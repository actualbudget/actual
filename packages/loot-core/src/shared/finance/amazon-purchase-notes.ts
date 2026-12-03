import { getCurrency } from '#shared/currencies';

export type AmazonPurchaseDraft = Readonly<{
  sourceKey: string;
  orderId: string | null;
  date: string | null;
  currency: string | null;
  amount: number | null;
  summary: string;
  summaryTruncated?: boolean;
}>;

export function sameAmazonPurchaseSource(left: string, right: string): boolean {
  const pattern = /^(email:[^:]+):(?:delivery|refund|order)$/;
  const leftMatch = pattern.exec(left);
  const rightMatch = pattern.exec(right);
  return (
    left === right ||
    (!!leftMatch && !!rightMatch && leftMatch[1] === rightMatch[1])
  );
}

export function isEligibleAmazonPurchaseTarget(transaction: {
  is_parent?: boolean;
  is_child?: boolean;
  parent_id?: string | null;
  reconciled?: boolean;
  starting_balance_flag?: boolean;
  tombstone?: boolean;
  _deleted?: boolean;
  transfer_id?: string | null;
}): boolean {
  return !(
    transaction.is_parent ||
    transaction.is_child ||
    transaction.parent_id ||
    transaction.reconciled ||
    transaction.starting_balance_flag ||
    transaction.tombstone ||
    transaction._deleted ||
    transaction.transfer_id
  );
}

const blockPattern =
  /^\[amazon-purchase v1 ([a-zA-Z0-9:_-]{1,120})\]\nOrder: [^\n]*\nEvent date: [^\n]*\nCurrency: [^\n]*\nAmount: [^\n]*\nSummary: [^\n]*\n(?:Summary truncated: yes\n)?\[\/amazon-purchase\]$/gm;

function clean(value: string, limit: number): string {
  return [
    ...value
      .normalize('NFC')
      .split('')
      .map(character => {
        const code = character.charCodeAt(0);
        return code <= 31 ||
          (code >= 127 && code <= 159) ||
          (code >= 0x202a && code <= 0x202e) ||
          (code >= 0x2066 && code <= 0x2069) ||
          character === '[' ||
          character === ']'
          ? ' '
          : character;
      })
      .join('')
      .replace(/\s+/g, ' ')
      .trim(),
  ]
    .slice(0, limit)
    .join('')
    .trimEnd();
}

export function normalizeAmazonPurchaseSummary(value: string): string {
  return clean(value, Infinity);
}

export function validateAmazonPurchaseDraft(draft: AmazonPurchaseDraft): void {
  if (
    !draft ||
    typeof draft.sourceKey !== 'string' ||
    !/^[a-zA-Z0-9:_-]{1,120}$/.test(draft.sourceKey) ||
    typeof draft.summary !== 'string' ||
    !clean(draft.summary, 4000) ||
    (draft.orderId !== null &&
      (typeof draft.orderId !== 'string' ||
        !/^\d{3}-\d{7}-\d{7}$/.test(draft.orderId))) ||
    (draft.date !== null &&
      (typeof draft.date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) ||
        new Date(`${draft.date}T00:00:00Z`).toISOString().slice(0, 10) !==
          draft.date)) ||
    (draft.currency !== null &&
      (typeof draft.currency !== 'string' ||
        !/^[A-Z]{3}$/.test(draft.currency) ||
        getCurrency(draft.currency).code !== draft.currency)) ||
    (draft.amount !== null &&
      (!Number.isSafeInteger(draft.amount) ||
        draft.amount <= 0 ||
        draft.amount > 1000000000000))
  ) {
    throw new Error('Invalid Amazon purchase draft.');
  }
}

export function createAmazonPurchaseNote(draft: AmazonPurchaseDraft): string {
  validateAmazonPurchaseDraft(draft);
  const places = draft.currency ? getCurrency(draft.currency).decimalPlaces : 2;
  const truncated =
    draft.summaryTruncated ||
    [...normalizeAmazonPurchaseSummary(draft.summary)].length > 4000;
  return `[amazon-purchase v1 ${draft.sourceKey}]\nOrder: ${draft.orderId ?? 'Unknown'}\nEvent date: ${draft.date ?? 'Unknown'}\nCurrency: ${draft.currency ?? 'Unknown'}\nAmount: ${draft.amount === null ? 'Unknown' : (draft.amount / 10 ** places).toFixed(places)}\nSummary: ${clean(draft.summary, 4000)}\n${truncated ? 'Summary truncated: yes\n' : ''}[/amazon-purchase]`;
}

export function extractAmazonPurchaseNotes(
  notes: string,
): readonly (AmazonPurchaseDraft & { block: string })[] {
  return [...notes.matchAll(blockPattern)].flatMap(match => {
    const lines = match[0].split('\n');
    const orderId = lines[1].slice(7);
    const date = lines[2].slice(12);
    const currency = lines[3].slice(10);
    const amountText = lines[4].slice(8);
    const code = currency === 'Unknown' ? null : currency;
    const places = code ? getCurrency(code).decimalPlaces : 2;
    const money = /^\d+(?:\.\d+)?$/.test(amountText)
      ? Math.round(Number(amountText) * 10 ** places)
      : null;
    const draft: AmazonPurchaseDraft = {
      sourceKey: match[1],
      orderId: orderId === 'Unknown' ? null : orderId,
      date: date === 'Unknown' ? null : date,
      amount: money,
      currency: code,
      summary: lines[5].slice(9),
      ...(lines[6] === 'Summary truncated: yes'
        ? { summaryTruncated: true }
        : {}),
    };
    if (amountText !== 'Unknown' && !money) return [];
    try {
      validateAmazonPurchaseDraft(draft);
      return createAmazonPurchaseNote(draft) === match[0]
        ? [{ ...draft, block: match[0] }]
        : [];
    } catch {
      return [];
    }
  });
}

export function upsertAmazonPurchaseNote(
  notes: string | null | undefined,
  draft: AmazonPurchaseDraft,
): string {
  const current = notes ?? '';
  const block = createAmazonPurchaseNote(draft);
  const matches = extractAmazonPurchaseNotes(current).filter(item =>
    sameAmazonPurchaseSource(item.sourceKey, draft.sourceKey),
  );
  if (matches.length > 1) {
    throw new Error('Duplicate Amazon purchase blocks require manual review.');
  }
  if (matches.length === 1) {
    const match = [...current.matchAll(blockPattern)].find(
      item => item[0] === matches[0].block,
    );
    if (!match) throw new Error('Amazon purchase block not found.');
    return (
      current.slice(0, match.index) +
      block +
      current.slice(match.index + match[0].length)
    );
  }
  return current
    ? `${current}${current.endsWith('\n') ? '' : '\n'}${block}`
    : block;
}

export function amazonPurchaseTargetFingerprint(target: {
  id: string;
  account?: string;
  amount: number;
  date: string;
  notes?: string | null;
  category?: string | null;
  payee?: string | null;
  cleared?: boolean;
  is_parent?: boolean;
  is_child?: boolean;
  parent_id?: string | null;
  reconciled?: boolean;
  starting_balance_flag?: boolean;
  tombstone?: boolean;
  _deleted?: boolean;
  transfer_id?: string | null;
  imported_id?: string | null;
  imported_payee?: string | null;
  sort_order?: number | null;
  schedule?: string | null;
}): string {
  return JSON.stringify([
    target.id,
    target.account ?? null,
    target.amount,
    target.date,
    target.notes ?? null,
    target.category ?? null,
    target.payee ?? null,
    !!target.cleared,
    !!target.is_parent,
    !!target.is_child,
    target.parent_id ?? null,
    !!target.reconciled,
    !!target.starting_balance_flag,
    !!target.tombstone,
    !!target._deleted,
    target.transfer_id ?? null,
    target.imported_id ?? null,
    target.imported_payee ?? null,
    target.sort_order ?? null,
    target.schedule ?? null,
  ]);
}
