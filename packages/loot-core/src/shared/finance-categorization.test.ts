import {
  categorizationFingerprint,
  createCategorizationReceiptEvidence,
  getDefaultSelectedCategorizationCandidateIds,
  planCategorizationApply,
  prepareCategorizationCandidates,
  requestCategorizationProposalsSequentially,
  splitCategorizationProviderBatches,
  toCategorizationGatewayCandidate,
  withCategorizationReceiptEvidence,
} from './finance-categorization';
import type {
  CategorizationTransactionSnapshot,
  PreparedCategorizationCandidate,
} from './finance-categorization';
import { createAmazonPurchaseNote } from './finance/amazon-purchase-notes';

function expense(
  overrides: Partial<CategorizationTransactionSnapshot> = {},
): CategorizationTransactionSnapshot {
  return {
    accountId: 'account-1',
    accountName: 'Checking',
    amount: -1_299,
    categoryId: null,
    date: '2026-08-01',
    importedPayee: 'CORNER SHOP 123',
    payeeId: 'payee-1',
    payeeName: 'Corner Shop',
    transactionId: 'transaction-1',
    ...overrides,
  };
}

function providerCandidate(
  candidateId: string,
): PreparedCategorizationCandidate {
  return {
    amount: '-12.99',
    amountInteger: -1_299,
    candidateId,
    currency: 'USD',
    date: '2026-08-01',
    description: 'CORNER SHOP 123',
    direction: 'outflow',
    fingerprint: 'fingerprint',
    transactionId: `transaction-${candidateId}`,
    transactionFingerprint: 'transaction-fingerprint',
  };
}

function amazonNote(source: number, summary: string) {
  return createAmazonPurchaseNote({
    sourceKey: `msg:purchase-${source}`,
    orderId: '123-4567890-1234567',
    date: '2026-08-01',
    amount: 499,
    currency: 'USD',
    summary,
  });
}

function gatewayCandidateForNotes(notes: string, receiptTranscript?: string) {
  const [candidate] = prepareCategorizationCandidates({
    transactions: [expense({ notes })],
    includeCategorized: false,
    currency: 'USD',
    decimalPlaces: 2,
    createCandidateId: () => 'candidate',
  }).candidates;
  return toCategorizationGatewayCandidate(
    receiptTranscript
      ? withCategorizationReceiptEvidence(candidate, {
          fingerprint: 'receipt-fingerprint',
          id: 'receipt-id',
          merchant: 'Market',
          transcript: receiptTranscript,
          transcriptRevision: 1,
        })
      : candidate,
  );
}

describe('finance categorization', () => {
  it('excludes categorized transactions by default and supports explicit inclusion', () => {
    const transactions = [
      expense(),
      expense({ transactionId: 'categorized', categoryId: 'groceries' }),
    ];
    const defaultResult = prepareCategorizationCandidates({
      transactions,
      includeCategorized: false,
      currency: 'USD',
      decimalPlaces: 2,
      createCandidateId: () => 'candidate',
    });
    const includedResult = prepareCategorizationCandidates({
      transactions,
      includeCategorized: true,
      currency: 'USD',
      decimalPlaces: 2,
      createCandidateId: () => 'candidate',
    });

    expect(defaultResult.candidates).toHaveLength(1);
    expect(defaultResult.skipped['already-categorized']).toBe(1);
    expect(includedResult.candidates).toHaveLength(2);
  });

  it('includes Capital One-style separate debit and credit records while excluding zero-value and protected rows', () => {
    const transactions = [
      expense({ transactionId: 'capital-one-credit', amount: 250_000 }),
      expense({ transactionId: 'capital-one-debit', amount: -12_345 }),
      expense({ transactionId: 'zero', amount: 0 }),
      expense({ transactionId: 'transfer', amount: 100, transferId: 'linked' }),
      expense({ transactionId: 'split', amount: 100, isChild: true }),
      expense({ transactionId: 'reconciled', amount: 100, reconciled: true }),
      expense({
        transactionId: 'starting-balance',
        amount: 100,
        startingBalance: true,
      }),
      expense({
        transactionId: 'off-budget',
        amount: 100,
        accountOffBudget: true,
      }),
      expense({ transactionId: 'deleted', amount: 100, deleted: true }),
      expense({
        transactionId: 'undescribed',
        amount: 100,
        importedPayee: '',
        payeeName: '',
      }),
    ];

    const result = prepareCategorizationCandidates({
      transactions,
      includeCategorized: false,
      currency: 'USD',
      decimalPlaces: 2,
      createCandidateId: () => 'candidate',
    });

    expect(result.candidates).toMatchObject([
      {
        amount: '2500.00',
        direction: 'inflow',
        transactionId: 'capital-one-credit',
      },
      {
        amount: '-123.45',
        direction: 'outflow',
        transactionId: 'capital-one-debit',
      },
    ]);
    expect(result.skipped).toMatchObject({
      deleted: 1,
      'missing-description': 1,
      'off-budget': 1,
      reconciled: 1,
      split: 1,
      'starting-balance': 1,
      transfer: 1,
      'zero-amount': 1,
    });
  });

  it('uses opaque candidate IDs and omits Actual IDs and notes from provider data', () => {
    const [candidate] = prepareCategorizationCandidates({
      transactions: [expense()],
      includeCategorized: false,
      currency: 'USD',
      decimalPlaces: 2,
      createCandidateId: () => 'opaque-candidate',
    }).candidates;

    expect(candidate).toMatchObject({
      amount: '-12.99',
      candidateId: 'opaque-candidate',
      currency: 'USD',
      description: 'CORNER SHOP 123',
      direction: 'outflow',
      payee: 'Corner Shop',
    });
    const providerPayload = toCategorizationGatewayCandidate(candidate);
    expect(providerPayload).not.toHaveProperty('transactionId');
    expect(providerPayload).not.toHaveProperty('fingerprint');
    expect(providerPayload).not.toHaveProperty('notes');
  });

  it('sends only bounded reviewed receipt evidence and fingerprints it locally', () => {
    const evidence = createCategorizationReceiptEvidence({
      fingerprint: 'receipt-fingerprint',
      id: 'receipt-id',
      merchant: 'Corner Shop',
      transcript: '🍎'.repeat(5_000),
      transcriptRevision: 1,
    });
    expect(evidence).toMatchObject({
      fingerprint: expect.stringContaining('receipt-fingerprint'),
      merchant: 'Corner Shop',
      truncated: true,
    });
    expect(
      new TextEncoder().encode(JSON.stringify(evidence)).byteLength,
    ).toBeLessThanOrEqual(8 * 1024);
    expect(Array.from(evidence?.transcript ?? '').length).toBeGreaterThan(0);
    expect(Array.from(evidence?.transcript ?? '').length).toBeLessThan(4_000);

    const candidate = withCategorizationReceiptEvidence(
      providerCandidate('receipt'),
      {
        fingerprint: 'receipt-fingerprint',
        id: 'receipt-id',
        merchant: 'Corner Shop',
        transcript: 'Apples, milk, and bread',
        transcriptRevision: 1,
      },
    );
    const providerPayload = toCategorizationGatewayCandidate(candidate);
    expect(providerPayload).toMatchObject({
      receipt: {
        merchant: 'Corner Shop',
        transcript: 'Apples, milk, and bread',
      },
    });
    expect(JSON.stringify(providerPayload)).not.toContain(
      'receipt-fingerprint',
    );
    expect(candidate.fingerprint).not.toBe('fingerprint');
  });

  it('serializes sanitized canonical purchase summaries but never local notes metadata', () => {
    const note = amazonNote(
      1,
      'Hiking boots 123-4567890-1234567 person@example.com https://private.example/a private.xyz/a •••• 6472 Visa 4242 Card 4111 1111 1111 1111 19 Maple St',
    );
    const payload = gatewayCandidateForNotes(
      [
        'unrelated-note-sentinel',
        note,
        note
          .replace('Event date:', 'Invalid date:')
          .replace('Hiking boots', 'invalid-note-sentinel'),
        '[amazon-purchase] arbitrary-manual-block [/amazon-purchase]',
      ].join('\n'),
    );

    expect(payload.amazon).toEqual({
      purchases: [
        {
          summary: expect.stringContaining('Hiking boots'),
          amount: 499,
          currency: 'USD',
        },
      ],
    });
    for (const secret of [
      'unrelated-note-sentinel',
      'msg:purchase-1',
      '123-4567890-1234567',
      'person@example.com',
      'person@',
      'private.example',
      'private.xyz',
      '6472',
      '4242',
      '4111',
      'Maple St',
      'invalid-note-sentinel',
      'arbitrary-manual-block',
    ]) {
      expect(JSON.stringify(payload)).not.toContain(secret);
    }
    expect(payload).not.toHaveProperty('notes');
    expect(payload).not.toHaveProperty('fingerprint');
  });

  it.each([
    {
      privateType: 'PO box address',
      summary: 'Hiking boots, sent to PO Box 817, Boston MA 02101',
      privateFragments: ['PO Box 817', 'Boston MA', '02101'],
    },
    {
      privateType: 'Unicode email address',
      summary: 'Hiking boots for josé@例え.jp',
      privateFragments: ['josé', '例え.jp'],
    },
    {
      privateType: 'payment security code and expiry',
      summary: 'Hiking boots — CVV 902; expiry 07/29',
      privateFragments: ['902', '07/29'],
    },
    {
      privateType: 'local file URL',
      summary: 'Hiking boots at file:///C:/Users/Test/receipts/boots.pdf',
      privateFragments: ['file://', 'C:/Users/Test/receipts/', 'boots.pdf'],
    },
  ])(
    'removes $privateType from the serialized purchase payload',
    ({ summary, privateFragments }) => {
      const payload = gatewayCandidateForNotes(amazonNote(1, summary));
      expect(payload.amazon?.purchases[0].summary).toContain('Hiking boots');
      const serializedPayload = JSON.stringify(payload);
      for (const fragment of privateFragments) {
        expect(serializedPayload).not.toContain(fragment);
      }
    },
  );

  it('omits Amazon evidence when the notes contain no recognized purchase', () => {
    expect(
      gatewayCandidateForNotes('Hiking boots\nSummary: manually added'),
    ).not.toHaveProperty('amazon');
  });

  it('limits Amazon evidence to the first twenty recognized sections and 4,000 code points', () => {
    const notes = Array.from({ length: 22 }, (_, index) =>
      amazonNote(index, `Item ${index} ${'x'.repeat(200)}`),
    ).join('\n');
    const { amazon } = gatewayCandidateForNotes(notes);
    expect(amazon?.purchases).toHaveLength(20);
    expect(amazon?.purchases[19].summary).toMatch(/^Item 19 /);
    expect(amazon?.truncated).toBe(true);
    expect(
      amazon?.purchases.reduce(
        (size, item) => size + Array.from(item.summary).length,
        0,
      ),
    ).toBe(4_000);
  });

  it('fits products and reviewed receipt evidence within the shared UTF-8 JSON limit', () => {
    const notes = Array.from({ length: 20 }, (_, index) =>
      amazonNote(index, `Item ${index} ${'🍎'.repeat(200)}`),
    ).join('\n');
    const { amazon, receipt } = gatewayCandidateForNotes(
      notes,
      'Bananas and milk ' + '🍌'.repeat(4_000),
    );
    expect(amazon?.purchases[0].summary).toMatch(/^Item 0 /);
    expect(amazon?.truncated).toBe(true);
    expect(receipt).toMatchObject({
      merchant: 'Market',
      transcript: expect.stringMatching(/^B/),
      truncated: true,
    });
    expect(
      new TextEncoder().encode(JSON.stringify({ amazon, receipt })).byteLength,
    ).toBeLessThanOrEqual(8 * 1024);
  });

  it('invalidates the local preview even when only unrelated notes change', () => {
    const preview = expense({ notes: 'private before' });
    expect(
      categorizationFingerprint(expense({ notes: 'private after' })),
    ).not.toBe(categorizationFingerprint(preview));
  });

  it('chunks no more than 25 candidates and requests batches sequentially', async () => {
    const candidates = Array.from({ length: 51 }, (_, index) =>
      providerCandidate(String(index)),
    );
    expect(
      splitCategorizationProviderBatches(candidates).map(x => x.length),
    ).toEqual([25, 25, 1]);

    let activeRequests = 0;
    let maximumActiveRequests = 0;
    const requestedBatchSizes: number[] = [];
    const proposals = await requestCategorizationProposalsSequentially({
      candidates,
      allowedCategoryIds: new Set(['groceries']),
      requestBatch: async batch => {
        activeRequests++;
        maximumActiveRequests = Math.max(maximumActiveRequests, activeRequests);
        requestedBatchSizes.push(batch.length);
        await Promise.resolve();
        activeRequests--;
        return batch.map(candidate => ({
          candidateId: candidate.candidateId,
          categoryId: 'groceries',
          confidence: 'high' as const,
          explanation: 'Matches the merchant.',
        }));
      },
    });

    expect(proposals).toEqual({
      outcome: 'complete',
      proposals: expect.arrayContaining([
        expect.objectContaining({ candidateId: '0' }),
      ]),
    });
    expect(proposals.proposals).toHaveLength(51);
    expect(requestedBatchSizes).toEqual([25, 25, 1]);
    expect(maximumActiveRequests).toBe(1);
  });

  it('keeps completed batches reviewable when a later batch fails', async () => {
    const candidates = Array.from({ length: 26 }, (_, index) =>
      providerCandidate(String(index)),
    );
    const result = await requestCategorizationProposalsSequentially({
      candidates,
      allowedCategoryIds: new Set(['groceries']),
      requestBatch: async batch => {
        if (batch[0].candidateId === '25') {
          throw new Error('network-failure');
        }
        return batch.map(candidate => ({
          candidateId: candidate.candidateId,
          categoryId: 'groceries',
          confidence: 'high' as const,
          explanation: 'Matches the merchant.',
        }));
      },
    });

    expect(result.outcome).toBe('failed');
    expect(result.proposals).toHaveLength(25);
    expect(result.proposals[0]).toMatchObject({ candidateId: '0' });
  });

  it('stops before later batches after cancellation and keeps completed batches', async () => {
    const candidates = Array.from({ length: 51 }, (_, index) =>
      providerCandidate(String(index)),
    );
    const controller = new AbortController();
    const requestedBatchSizes: number[] = [];
    const result = await requestCategorizationProposalsSequentially({
      candidates,
      allowedCategoryIds: new Set(['groceries']),
      signal: controller.signal,
      requestBatch: async batch => {
        requestedBatchSizes.push(batch.length);
        controller.abort();
        return batch.map(candidate => ({
          candidateId: candidate.candidateId,
          categoryId: 'groceries',
          confidence: 'high' as const,
          explanation: 'Matches the merchant.',
        }));
      },
    });

    expect(result.outcome).toBe('aborted');
    expect(result.proposals).toHaveLength(25);
    expect(requestedBatchSizes).toEqual([25]);
  });

  it('returns a failed result for invalid provider output before any apply operation', async () => {
    const result = await requestCategorizationProposalsSequentially({
      candidates: [providerCandidate('one')],
      allowedCategoryIds: new Set(['groceries']),
      requestBatch: async () => [
        {
          candidateId: 'unknown',
          categoryId: 'groceries',
          confidence: 'high',
          explanation: 'Invalid candidate.',
        },
      ],
    });

    expect(result).toEqual({ outcome: 'failed', proposals: [] });
  });

  it('preselects only high-confidence proposals with a category', () => {
    expect(
      getDefaultSelectedCategorizationCandidateIds([
        {
          candidateId: 'high',
          categoryId: 'groceries',
          confidence: 'high',
          explanation: 'Strong match.',
        },
        {
          candidateId: 'medium',
          categoryId: 'groceries',
          confidence: 'medium',
          explanation: 'Possible match.',
        },
        {
          candidateId: 'none',
          categoryId: null,
          confidence: 'high',
          explanation: 'No suitable category.',
        },
      ]),
    ).toEqual(new Set(['high']));
  });

  it('partially applies valid rows while skipping stale and disallowed proposals', () => {
    const valid = expense();
    const stale = expense({ transactionId: 'stale' });
    const disallowed = expense({ transactionId: 'disallowed' });

    const result = planCategorizationApply({
      proposals: [
        {
          transactionId: valid.transactionId,
          categoryId: 'groceries',
          fingerprint: categorizationFingerprint(valid),
        },
        {
          transactionId: stale.transactionId,
          categoryId: 'groceries',
          fingerprint: categorizationFingerprint(stale),
        },
        {
          transactionId: disallowed.transactionId,
          categoryId: 'travel',
          fingerprint: categorizationFingerprint(disallowed),
        },
      ],
      currentTransactions: [valid, { ...stale, amount: -2_000 }, disallowed],
      allowedCategoryIds: new Set(['groceries']),
      includeCategorized: false,
    });

    expect(result.updates).toEqual([
      { id: 'transaction-1', category: 'groceries' },
    ]);
    expect(result.skipped).toEqual([
      { transactionId: 'stale', reason: 'stale' },
      { transactionId: 'disallowed', reason: 'category-not-allowed' },
    ]);
  });

  it('allows configured income and expense categories for positive inflows and refunds', () => {
    const income = expense({ amount: 250_000, transactionId: 'paycheck' });
    const refund = expense({ amount: 2_499, transactionId: 'refund' });
    const result = planCategorizationApply({
      proposals: [
        {
          transactionId: income.transactionId,
          categoryId: 'salary',
          fingerprint: categorizationFingerprint(income),
        },
        {
          transactionId: refund.transactionId,
          categoryId: 'groceries',
          fingerprint: categorizationFingerprint(refund),
        },
      ],
      currentTransactions: [income, refund],
      allowedCategoryIds: new Set(['salary', 'groceries']),
      includeCategorized: false,
    });

    expect(result).toEqual({
      skipped: [],
      updates: [
        { id: 'paycheck', category: 'salary' },
        { id: 'refund', category: 'groceries' },
      ],
    });
  });
});
