import { extractAmazonPurchaseNotes } from './finance/amazon-purchase-notes';

export const maximumCategorizationCandidates = 5_000;
export const maximumCategorizationProviderBatchSize = 25;
export const maximumCategorizationReceiptEvidenceBytes = 8 * 1024;
export const maximumCategorizationReceiptMerchantLength = 128;
export const maximumCategorizationReceiptTranscriptLength = 4_000;
const maximumCategorizationAmazonPurchases = 20;
const maximumCategorizationAmazonCodePoints = 4_000;

export type CategorizationConfidence = 'high' | 'medium' | 'low';

export type CategorizationTransactionSnapshot = {
  accountId: string;
  accountName?: string | null;
  accountOffBudget?: boolean;
  amount: number;
  categoryId?: string | null;
  date: string;
  deleted?: boolean;
  importedPayee?: string | null;
  isChild?: boolean;
  isParent?: boolean;
  notes?: string | null;
  parentId?: string | null;
  payeeId?: string | null;
  payeeIsTransfer?: boolean;
  payeeName?: string | null;
  reconciled?: boolean;
  startingBalance?: boolean;
  transactionId: string;
  transferId?: string | null;
};

export type CategorizationIneligibilityReason =
  | 'already-categorized'
  | 'deleted'
  | 'missing-description'
  | 'off-budget'
  | 'reconciled'
  | 'split'
  | 'starting-balance'
  | 'transfer'
  | 'zero-amount';

export type CategorizationTransactionDirection = 'inflow' | 'outflow';

export type PreparedCategorizationCandidate = {
  account?: string;
  amount: string;
  amountInteger: number;
  candidateId: string;
  currentCategoryId?: string | null;
  currency: string;
  date: string;
  description?: string;
  direction: CategorizationTransactionDirection;
  fingerprint: string;
  notes?: string | null;
  payee?: string;
  receiptEvidence?: CategorizationReceiptEvidence;
  transactionId: string;
  transactionFingerprint: string;
};

export type CategorizationReceiptEvidence = {
  fingerprint: string;
  merchant?: string;
  transcript: string;
  truncated: boolean;
};

export type CategorizationReceiptSource = {
  fingerprint: string;
  id: string;
  merchant: string | null;
  transcript: string;
  transcriptRevision: number;
};

type CategorizationAmazonPurchase = {
  summary: string;
  amount?: number;
  currency?: string;
};

export type CategorizationGatewayCandidate = {
  account?: string;
  amazon?: {
    purchases: CategorizationAmazonPurchase[];
    truncated?: true;
  };
  amount: string;
  candidate_id: string;
  currency: string;
  date: string;
  description?: string;
  direction: CategorizationTransactionDirection;
  payee?: string;
  receipt?: {
    merchant?: string;
    transcript: string;
    truncated?: true;
  };
};

export type CategorizationProposal = {
  candidateId: string;
  categoryId: string | null;
  confidence: CategorizationConfidence;
  explanation: string;
};

export type CategorizationProposalRequestResult = {
  outcome: 'aborted' | 'complete' | 'failed';
  proposals: CategorizationProposal[];
};

export type CategorizationApplyProposal = {
  categoryId: string;
  fingerprint: string;
  transactionId: string;
};

export type CategorizationApplySkipReason =
  | CategorizationIneligibilityReason
  | 'category-not-allowed'
  | 'duplicate-transaction'
  | 'missing'
  | 'stale';

export function categorizationFingerprint(
  transaction: CategorizationTransactionSnapshot,
  receiptFingerprint: string | null = null,
): string {
  return combineCategorizationFingerprint(
    categorizationTransactionFingerprint(transaction),
    receiptFingerprint,
  );
}

export function categorizationTransactionFingerprint(
  transaction: CategorizationTransactionSnapshot,
): string {
  return JSON.stringify([
    transaction.date,
    transaction.amount,
    transaction.accountId,
    transaction.accountName ?? null,
    transaction.payeeId ?? null,
    transaction.payeeName ?? null,
    transaction.importedPayee ?? null,
    transaction.categoryId ?? null,
    transaction.notes ?? null,
  ]);
}

export function combineCategorizationFingerprint(
  transactionFingerprint: string,
  receiptFingerprint: string | null,
): string {
  return JSON.stringify([transactionFingerprint, receiptFingerprint]);
}

export function createCategorizationReceiptEvidence(
  receipt: CategorizationReceiptSource,
): CategorizationReceiptEvidence | null {
  if (!receipt.fingerprint || !receipt.id) return null;

  const merchant = limitCodePoints(
    receipt.merchant ?? '',
    maximumCategorizationReceiptMerchantLength,
  );
  const preparedTranscript = redactCategorizationSensitiveText(
    receipt.transcript,
  );
  const transcript = limitReceiptTranscript(
    preparedTranscript,
    maximumCategorizationReceiptTranscriptLength,
  );
  if (!transcript) return null;

  const evidence: CategorizationReceiptEvidence = {
    fingerprint: JSON.stringify([
      receipt.id,
      receipt.transcriptRevision,
      receipt.fingerprint,
    ]),
    ...(merchant ? { merchant } : {}),
    transcript,
    truncated:
      merchant !== (receipt.merchant ?? '') ||
      transcript !== receipt.transcript,
  };
  if (
    receiptEvidenceByteLength(evidence) >
    maximumCategorizationReceiptEvidenceBytes
  ) {
    evidence.truncated = true;
    const transcriptCodePoints = Array.from(evidence.transcript);
    let lowerBound = 0;
    let upperBound = transcriptCodePoints.length;
    while (lowerBound < upperBound) {
      const candidateLength = Math.ceil((lowerBound + upperBound) / 2);
      evidence.transcript = transcriptCodePoints
        .slice(0, candidateLength)
        .join('');
      if (
        receiptEvidenceByteLength(evidence) <=
        maximumCategorizationReceiptEvidenceBytes
      ) {
        lowerBound = candidateLength;
      } else {
        upperBound = candidateLength - 1;
      }
    }
    evidence.transcript = transcriptCodePoints.slice(0, lowerBound).join('');
  }
  return evidence.transcript ? evidence : null;
}

export function withCategorizationReceiptEvidence(
  candidate: PreparedCategorizationCandidate,
  receipt: CategorizationReceiptSource | null | undefined,
): PreparedCategorizationCandidate {
  const receiptEvidence = receipt
    ? createCategorizationReceiptEvidence(receipt)
    : undefined;
  return {
    ...candidate,
    ...(receiptEvidence ? { receiptEvidence } : {}),
    fingerprint: combineCategorizationFingerprint(
      candidate.transactionFingerprint,
      receiptEvidence?.fingerprint ?? null,
    ),
  };
}

export function getCategorizationIneligibilityReason(
  transaction: CategorizationTransactionSnapshot,
  includeCategorized: boolean,
): CategorizationIneligibilityReason | null {
  if (transaction.deleted) return 'deleted';
  if (transaction.isParent || transaction.isChild || transaction.parentId) {
    return 'split';
  }
  if (transaction.reconciled) return 'reconciled';
  if (transaction.startingBalance) return 'starting-balance';
  if (transaction.transferId || transaction.payeeIsTransfer) {
    return 'transfer';
  }
  if (transaction.accountOffBudget) return 'off-budget';
  if (transaction.amount === 0) return 'zero-amount';

  const description = transaction.importedPayee?.trim();
  const payee = transaction.payeeName?.trim();
  if (!description && !payee) return 'missing-description';
  if (!includeCategorized && transaction.categoryId) {
    return 'already-categorized';
  }
  return null;
}

export function prepareCategorizationCandidates({
  transactions,
  includeCategorized,
  currency,
  decimalPlaces,
  createCandidateId,
}: {
  transactions: CategorizationTransactionSnapshot[];
  includeCategorized: boolean;
  currency: string;
  decimalPlaces: number;
  createCandidateId: () => string;
}): {
  candidates: PreparedCategorizationCandidate[];
  skipped: Record<CategorizationIneligibilityReason, number>;
} {
  const skipped: Record<CategorizationIneligibilityReason, number> = {
    'already-categorized': 0,
    deleted: 0,
    'missing-description': 0,
    'off-budget': 0,
    reconciled: 0,
    split: 0,
    'starting-balance': 0,
    transfer: 0,
    'zero-amount': 0,
  };
  const candidates: PreparedCategorizationCandidate[] = [];

  for (const transaction of transactions) {
    const ineligibilityReason = getCategorizationIneligibilityReason(
      transaction,
      includeCategorized,
    );
    if (ineligibilityReason) {
      skipped[ineligibilityReason]++;
      continue;
    }

    const importedDescription = transaction.importedPayee?.trim();
    const payeeName = transaction.payeeName?.trim();
    const transactionFingerprint =
      categorizationTransactionFingerprint(transaction);
    candidates.push({
      account: transaction.accountName?.trim() || undefined,
      amount: (transaction.amount / Math.pow(10, decimalPlaces)).toFixed(
        decimalPlaces,
      ),
      amountInteger: transaction.amount,
      candidateId: createCandidateId(),
      currentCategoryId: transaction.categoryId,
      currency,
      date: transaction.date,
      description: importedDescription || payeeName || undefined,
      direction: transaction.amount > 0 ? 'inflow' : 'outflow',
      fingerprint: combineCategorizationFingerprint(
        transactionFingerprint,
        null,
      ),
      notes: transaction.notes,
      payee:
        payeeName && payeeName !== importedDescription ? payeeName : undefined,
      transactionId: transaction.transactionId,
      transactionFingerprint,
    });
  }

  return { candidates, skipped };
}

export function splitCategorizationProviderBatches<T>(items: T[]): T[][] {
  const batches: T[][] = [];
  for (
    let offset = 0;
    offset < items.length;
    offset += maximumCategorizationProviderBatchSize
  ) {
    batches.push(
      items.slice(offset, offset + maximumCategorizationProviderBatchSize),
    );
  }
  return batches;
}

export function toCategorizationGatewayCandidate(
  candidate: PreparedCategorizationCandidate,
): CategorizationGatewayCandidate {
  return {
    account: candidate.account,
    amount: candidate.amount,
    candidate_id: candidate.candidateId,
    currency: candidate.currency,
    date: candidate.date,
    description: candidate.description,
    direction: candidate.direction,
    payee: candidate.payee,
    ...toCategorizationGatewayEvidence(candidate),
  };
}

function toCategorizationGatewayEvidence(
  candidate: PreparedCategorizationCandidate,
): Pick<CategorizationGatewayCandidate, 'amazon' | 'receipt'> {
  const reviewedReceipt = candidate.receiptEvidence;
  let receipt: CategorizationGatewayCandidate['receipt'] = reviewedReceipt
    ? {
        ...(reviewedReceipt.merchant
          ? { merchant: reviewedReceipt.merchant }
          : {}),
        transcript: reviewedReceipt.transcript,
        ...(reviewedReceipt.truncated ? { truncated: true } : {}),
      }
    : undefined;
  const notes = candidate.notes
    ? extractAmazonPurchaseNotes(candidate.notes)
    : [];
  if (notes.length === 0) return receipt ? { receipt } : {};

  const minimumReceipt = receipt
    ? {
        ...receipt,
        transcript: Array.from(receipt.transcript)[0],
        truncated: true,
      }
    : undefined;
  const purchases: CategorizationAmazonPurchase[] = [];
  let truncated =
    notes.length > maximumCategorizationAmazonPurchases ||
    notes.some(note => note.summaryTruncated);
  let availableCodePoints = maximumCategorizationAmazonCodePoints;
  for (const note of notes.slice(0, maximumCategorizationAmazonPurchases)) {
    const summary = redactAmazonPurchaseSummary(
      note.summary,
      note.sourceKey,
      note.orderId,
    );
    if (!summary) continue;
    const purchase: CategorizationAmazonPurchase = {
      summary: '',
      ...(note.amount !== null && note.currency !== null
        ? { amount: note.amount, currency: note.currency }
        : {}),
    };
    purchases.push(purchase);
    purchase.summary = largestEvidencePrefix(
      Array.from(summary).slice(0, availableCodePoints),
      prefix => {
        purchase.summary = prefix;
        return (
          evidenceByteLength({
            amazon: { purchases, truncated: true },
            receipt: minimumReceipt,
          }) <= maximumCategorizationReceiptEvidenceBytes
        );
      },
    ).trimEnd();
    if (!purchase.summary) purchases.pop();
    availableCodePoints -= Array.from(purchase.summary).length;
    if (purchase.summary !== summary) {
      truncated = true;
      break;
    }
  }
  if (!purchases.length) return receipt ? { receipt } : {};
  const amazon = {
    purchases,
    ...(truncated ? { truncated: true as const } : {}),
  };
  if (
    receipt &&
    evidenceByteLength({ amazon, receipt }) >
      maximumCategorizationReceiptEvidenceBytes
  ) {
    const truncatedReceipt = { ...receipt, truncated: true as const };
    truncatedReceipt.transcript = largestEvidencePrefix(
      Array.from(receipt.transcript),
      transcript =>
        evidenceByteLength({
          amazon,
          receipt: { ...truncatedReceipt, transcript },
        }) <= maximumCategorizationReceiptEvidenceBytes,
    ).trimEnd();
    receipt = truncatedReceipt;
  }
  return { amazon, ...(receipt ? { receipt } : {}) };
}

function largestEvidencePrefix(
  characters: string[],
  fits: (prefix: string) => boolean,
): string {
  let start = 0;
  let end = characters.length;
  while (start < end) {
    const length = Math.ceil((start + end) / 2);
    if (fits(characters.slice(0, length).join(''))) {
      start = length;
    } else {
      end = length - 1;
    }
  }
  return characters.slice(0, start).join('');
}

export function validateCategorizationProposals(
  candidates: PreparedCategorizationCandidate[],
  proposals: CategorizationProposal[],
  allowedCategoryIds: ReadonlySet<string>,
): CategorizationProposal[] | null {
  if (proposals.length !== candidates.length) return null;

  const expectedCandidateIds = new Set(
    candidates.map(candidate => candidate.candidateId),
  );
  const seenCandidateIds = new Set<string>();
  for (const proposal of proposals) {
    if (
      !expectedCandidateIds.has(proposal.candidateId) ||
      seenCandidateIds.has(proposal.candidateId) ||
      (proposal.categoryId !== null &&
        !allowedCategoryIds.has(proposal.categoryId)) ||
      !['high', 'medium', 'low'].includes(proposal.confidence) ||
      typeof proposal.explanation !== 'string' ||
      proposal.explanation.length > 240
    ) {
      return null;
    }
    seenCandidateIds.add(proposal.candidateId);
  }

  return proposals;
}

export async function requestCategorizationProposalsSequentially({
  candidates,
  allowedCategoryIds,
  requestBatch,
  signal,
}: {
  candidates: PreparedCategorizationCandidate[];
  allowedCategoryIds: ReadonlySet<string>;
  requestBatch: (
    batch: PreparedCategorizationCandidate[],
    signal: AbortSignal | undefined,
  ) => Promise<CategorizationProposal[]>;
  signal?: AbortSignal;
}): Promise<CategorizationProposalRequestResult> {
  const proposals: CategorizationProposal[] = [];
  for (const batch of splitCategorizationProviderBatches(candidates)) {
    if (signal?.aborted) return { outcome: 'aborted', proposals };

    let response: CategorizationProposal[];
    try {
      response = await requestBatch(batch, signal);
    } catch {
      return { outcome: signal?.aborted ? 'aborted' : 'failed', proposals };
    }
    const batchProposals = validateCategorizationProposals(
      batch,
      response,
      allowedCategoryIds,
    );
    if (!batchProposals) {
      return { outcome: 'failed', proposals };
    }
    proposals.push(...batchProposals);
  }
  return { outcome: 'complete', proposals };
}

export function getDefaultSelectedCategorizationCandidateIds(
  proposals: CategorizationProposal[],
): Set<string> {
  return new Set(
    proposals
      .filter(
        proposal =>
          proposal.confidence === 'high' && proposal.categoryId !== null,
      )
      .map(proposal => proposal.candidateId),
  );
}

export function planCategorizationApply({
  proposals,
  currentTransactions,
  allowedCategoryIds,
  includeCategorized,
  receiptEvidenceByTransactionId,
}: {
  proposals: CategorizationApplyProposal[];
  currentTransactions: CategorizationTransactionSnapshot[];
  allowedCategoryIds: ReadonlySet<string>;
  includeCategorized: boolean;
  receiptEvidenceByTransactionId?: ReadonlyMap<
    string,
    CategorizationReceiptEvidence
  >;
}): {
  skipped: Array<{
    reason: CategorizationApplySkipReason;
    transactionId: string;
  }>;
  updates: Array<{ category: string; id: string }>;
} {
  const transactionsById = new Map(
    currentTransactions.map(transaction => [
      transaction.transactionId,
      transaction,
    ]),
  );
  const seenTransactionIds = new Set<string>();
  const skipped: Array<{
    reason: CategorizationApplySkipReason;
    transactionId: string;
  }> = [];
  const updates: Array<{ category: string; id: string }> = [];

  for (const proposal of proposals) {
    if (seenTransactionIds.has(proposal.transactionId)) {
      skipped.push({
        reason: 'duplicate-transaction',
        transactionId: proposal.transactionId,
      });
      continue;
    }
    seenTransactionIds.add(proposal.transactionId);

    const transaction = transactionsById.get(proposal.transactionId);
    if (!transaction) {
      skipped.push({
        reason: 'missing',
        transactionId: proposal.transactionId,
      });
      continue;
    }
    if (
      categorizationFingerprint(
        transaction,
        receiptEvidenceByTransactionId?.get(transaction.transactionId)
          ?.fingerprint ?? null,
      ) !== proposal.fingerprint
    ) {
      skipped.push({
        reason: 'stale',
        transactionId: proposal.transactionId,
      });
      continue;
    }

    const ineligibilityReason = getCategorizationIneligibilityReason(
      transaction,
      includeCategorized,
    );
    if (ineligibilityReason) {
      skipped.push({
        reason: ineligibilityReason,
        transactionId: proposal.transactionId,
      });
      continue;
    }
    if (!allowedCategoryIds.has(proposal.categoryId)) {
      skipped.push({
        reason: 'category-not-allowed',
        transactionId: proposal.transactionId,
      });
      continue;
    }

    updates.push({ id: proposal.transactionId, category: proposal.categoryId });
  }

  return { skipped, updates };
}

function limitCodePoints(value: string, maximum: number): string {
  return Array.from(value.normalize('NFKC').replace(/\s+/g, ' ').trim())
    .slice(0, maximum)
    .join('');
}

function limitReceiptTranscript(value: string, maximum: number): string {
  return Array.from(value.normalize('NFKC').replace(/\r\n?/g, '\n').trim())
    .slice(0, maximum)
    .join('');
}

function redactAmazonPurchaseSummary(
  summary: string,
  sourceKey: string,
  orderId: string | null,
): string {
  const normalized = summary.normalize('NFKC').replace(/\p{Cf}/gu, '');
  const withoutLocalIdentifiers = normalized.replaceAll(sourceKey, ' ');
  const withoutOrderId = orderId
    ? withoutLocalIdentifiers.replaceAll(orderId, ' ')
    : withoutLocalIdentifiers;
  return redactCategorizationSensitiveText(
    withoutOrderId
      .replace(/\b(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S+/gi, ' ')
      .replace(
        /[\p{L}\p{M}\p{N}._%+-]+@[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+/gu,
        ' ',
      )
      .replace(/\b\d{3}[-‐‑–— ]\d{7}[-‐‑–— ]\d{7}\b/g, '')
      .replace(/\bemail:[a-f\d]+:(?:delivery|order|refund)\b/gi, '')
      .replace(/(?:[•*x]\s*){2,}\d{4}\b/gi, '')
      .replace(
        /\b(?:cvv2?|cvc2?|cid|(?:card\s+)?security code)\s*[:#=-]?\s*\d{3,4}\b/gi,
        ' ',
      )
      .replace(
        /\b(?:exp(?:iry|iration)?|expires?)(?:\s+date)?[.\s]*[:#=-]?\s*(?:0?[1-9]|1[0-2])\s*[/.-]\s*(?:\d{4}|\d{2})\b/gi,
        ' ',
      )
      .replace(
        /\b(?:message-id|reply-to|from|to|subject|received|date|mailing address|shipping address|billing address|payment method|ship to|sold to)\s*:.*/i,
        '',
      )
      .replace(
        /\b(?:p\.?\s*o\.?|post office)\s+box\s+(?:no\.?\s*)?#?\s*[a-z\d-]*\d[a-z\d-]*\b.*/gi,
        '',
      )
      .replace(
        /\b\d{1,6}\s+(?:[\p{L}\d.'-]+\s+){1,5}(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|court|ct|way|place|pl)\b\.?[^\n]*/giu,
        '',
      ),
  )
    .replace(
      /\b(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}\b(?:[/:?#]\S*)?/gi,
      '',
    )
    .replace(/\[redacted[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function redactCategorizationSensitiveText(value: string): string {
  return value
    .replace(/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, '[redacted email]')
    .replace(
      /\b(?:\+?\d{1,2}[ -]?)?(?:\(?\d{3}\)?[ -]?)\d{3}[ -]?\d{4}\b/g,
      '[redacted phone]',
    )
    .replace(/\b(?:\d[ -]?){11,18}\d\b/g, '[redacted card]')
    .replace(
      /\b(?:visa|mastercard|amex|american express|discover)\b(?:[^\n\d]{0,24}\d{4})?/gi,
      '[redacted payment method]',
    )
    .replace(
      /\b(?:card|credit(?:\s+card)?|debit(?:\s+card)?|account|acct)\b[^\n\d]{0,24}(?:(?:x|\*)[ -]?){0,12}\d{4}\b/gi,
      '[redacted payment detail]',
    )
    .replace(
      /\b(?:ending(?:\s+in)?|last\s*(?:four|4))\s*[:#-]?\s*\d{4}\b/gi,
      '[redacted payment detail]',
    )
    .replace(
      /\b(?:order|receipt|transaction|txn|reference|ref|authorization|authorisation|auth|approval|customer|member(?:ship)?|loyalty|account|acct)\s*(?:(?:id|no\.?|number)\s*)?(?:[:#=-]{1,2}\s*|\s+)(?=[a-z0-9*-]*\d)[a-z0-9*-]{3,}\b/gi,
      '[redacted identifier]',
    )
    .replace(/(^|[^\d])(?:\d{1,4}[./-]){2}\d{2,4}/g, '$1[redacted date]')
    .replace(
      /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,)?\s+\d{2,4}\b/gi,
      '[redacted date]',
    )
    .replace(
      /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{2,4}\b/gi,
      '[redacted date]',
    );
}

function receiptEvidenceByteLength(
  value: CategorizationReceiptEvidence,
): number {
  return evidenceByteLength(value);
}

function evidenceByteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}
