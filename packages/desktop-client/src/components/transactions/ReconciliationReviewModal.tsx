import React, { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogTrigger } from 'react-aria-components';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgInformationCircle } from '@actual-app/components/icons/v2';
import { Input } from '@actual-app/components/input';
import { Paragraph } from '@actual-app/components/paragraph';
import { Popover } from '@actual-app/components/popover';
import { SpaceBetween } from '@actual-app/components/space-between';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import {
  isReconciliationScoreThreshold,
  maximumReconciliationScore,
  minimumReconciliationScore,
  qualifiesForReconciliationScoreMerge,
} from '@actual-app/core/shared/finance/reconciliation-score';
import type { NativeReconciliationCandidate } from '@actual-app/core/types/finance';

import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { FinancialText } from '#components/FinancialText';
import { useAccounts } from '#hooks/useAccounts';
import { useCategories } from '#hooks/useCategories';
import { useFormat } from '#hooks/useFormat';

type ReconciliationDecision = 'keep-both' | 'deferred';

function Confidence({
  confidence,
}: {
  confidence: NativeReconciliationCandidate['confidence'];
}) {
  switch (confidence) {
    case 'high':
      return <Trans>High confidence</Trans>;
    case 'medium':
      return <Trans>Medium confidence</Trans>;
    case 'low':
      return <Trans>Low confidence</Trans>;
    default:
      return unreachableLabel(confidence);
  }
}

function Reason({
  reason,
}: {
  reason: NativeReconciliationCandidate['reasons'][number];
}) {
  switch (reason) {
    case 'same-imported-id':
      return <Trans>Same imported transaction ID</Trans>;
    case 'both-imported':
      return <Trans>Both transactions came from imports</Trans>;
    case 'same-date':
      return <Trans>Same transaction date</Trans>;
    case 'nearby-date':
      return <Trans>Transaction dates are close</Trans>;
    case 'same-payee':
      return <Trans>Same normalized merchant</Trans>;
    case 'missing-payee':
      return <Trans>Merchant evidence is unavailable</Trans>;
    case 'different-payee':
      return <Trans>Merchant names differ</Trans>;
    case 'cleared-state-differs':
      return <Trans>Cleared states differ</Trans>;
    default:
      return unreachableLabel(reason);
  }
}

function unreachableLabel(value: never): never {
  throw new Error(`Unexpected reconciliation label: ${String(value)}`);
}

export function ReconciliationReviewModal() {
  const { t } = useTranslation();
  const format = useFormat();
  const { data: accounts = [] } = useAccounts();
  const { data: { list: categories } = { list: [] } } = useCategories();
  const [candidates, setCandidates] = useState<
    readonly NativeReconciliationCandidate[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [queuedCandidateKeys, setQueuedCandidateKeys] = useState(
    () => new Set<string>(),
  );
  const [minimumScore, setMinimumScore] = useState('100');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCandidates = useCallback(
    async (queueToPreserve: readonly NativeReconciliationCandidate[] = []) => {
      try {
        const refreshedCandidates = await send('finance/reconciliation-list');
        const queuedFingerprints = new Map(
          queueToPreserve.map(candidate => [
            candidate.candidateKey,
            candidate.fingerprint,
          ]),
        );
        const preservedQueue = new Set(
          refreshedCandidates
            .filter(
              candidate =>
                queuedFingerprints.get(candidate.candidateKey) ===
                candidate.fingerprint,
            )
            .map(candidate => candidate.candidateKey),
        );
        setCandidates(refreshedCandidates);
        setQueuedCandidateKeys(preservedQueue);
        if (preservedQueue.size < queueToPreserve.length) {
          setNotice(
            t(
              'Some queued pairs changed and were unqueued. Review them again.',
            ),
          );
        }
      } catch {
        setError(
          t(
            'Could not load duplicate suggestions. Reopen this review to retry.',
          ),
        );
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

  const queuedCandidates = candidates.filter(candidate =>
    queuedCandidateKeys.has(candidate.candidateKey),
  );
  const queuedTransactionIds = new Set(
    queuedCandidates.flatMap(candidate => candidate.transactionIds),
  );
  const scoreThreshold = Number(minimumScore);
  const validThreshold = isReconciliationScoreThreshold(scoreThreshold);
  const scoreMatches = validThreshold
    ? candidates.filter(candidate =>
        qualifiesForReconciliationScoreMerge(candidate, scoreThreshold),
      )
    : [];

  function toggleQueue(candidate: NativeReconciliationCandidate) {
    setNotice(null);
    setQueuedCandidateKeys(previous => {
      const next = new Set(previous);
      if (!next.delete(candidate.candidateKey)) {
        next.add(candidate.candidateKey);
      }
      return next;
    });
  }

  function queueByScore() {
    const matchingCandidates = scoreMatches.filter(candidate =>
      candidate.transactionIds.every(id => !queuedTransactionIds.has(id)),
    );
    if (matchingCandidates.length === 0) {
      setNotice(t('No additional pairs qualify at this score.'));
      return;
    }
    setQueuedCandidateKeys(
      previous =>
        new Set([
          ...previous,
          ...matchingCandidates.map(candidate => candidate.candidateKey),
        ]),
    );
    setNotice(
      t('Added to the merge queue: {{count}}.', {
        count: matchingCandidates.length,
      }),
    );
  }

  async function applyMerges(
    selectedCandidates: readonly NativeReconciliationCandidate[],
    minimumScore?: number,
  ) {
    if (working || selectedCandidates.length === 0) return;

    const selections = selectedCandidates.map(
      ({ candidateKey, fingerprint }) => ({
        candidateKey,
        fingerprint,
      }),
    );
    const mergingTransactionIds = new Set(
      selectedCandidates.flatMap(candidate => candidate.transactionIds),
    );
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      const result =
        minimumScore === undefined
          ? await send('finance/reconciliation-merge-batch', selections)
          : await send('finance/reconciliation-merge-by-score', {
              minimumScore,
              selections,
            });
      if (result.status === 'merged') {
        setQueuedCandidateKeys(new Set());
        setCandidates(previous =>
          previous.filter(candidate =>
            candidate.transactionIds.every(
              id => !mergingTransactionIds.has(id),
            ),
          ),
        );
        setNotice(
          result.count === 1
            ? t('Merged one duplicate pair. Use Undo to restore it.')
            : t(
                'Merged {{count}} duplicate pairs. Use Undo to restore the batch.',
                { count: result.count },
              ),
        );
        await loadCandidates();
      } else if (result.status === 'stale' || result.status === 'conflict') {
        setQueuedCandidateKeys(new Set());
        setCandidates([]);
        setError(
          t(
            'Nothing was merged. One or more pairs changed or are no longer eligible. Review the updated suggestions.',
          ),
        );
        await loadCandidates();
      } else {
        setError(
          t(
            'The merge request was invalid. Reopen duplicate review and try again.',
          ),
        );
      }
    } catch {
      setError(
        t(
          'Could not confirm the merge. Reopen duplicate review and check the transactions before trying again.',
        ),
      );
    } finally {
      setWorking(false);
    }
  }

  async function decide(
    candidate: NativeReconciliationCandidate,
    decision: ReconciliationDecision,
  ) {
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      const result = await send('finance/reconciliation-decide', {
        candidateKey: candidate.candidateKey,
        fingerprint: candidate.fingerprint,
        decision,
      });
      if (result.status === 'stale') {
        setQueuedCandidateKeys(new Set());
        setCandidates([]);
        setError(
          t('This duplicate suggestion changed. Refresh and review it again.'),
        );
        await loadCandidates();
        return;
      }
      setCandidates(previous =>
        previous.filter(item => item.candidateKey !== candidate.candidateKey),
      );
      if (
        candidates.length === 1 ||
        (decision === 'keep-both' && candidate.hasCompetingSuggestion)
      ) {
        await loadCandidates(queuedCandidates);
      }
    } catch {
      setError(t('The duplicate decision could not be applied.'));
    } finally {
      setWorking(false);
    }
  }

  return (
    <Modal
      name="reconciliation-review"
      containerProps={{
        style: {
          width: 820,
          maxHeight: 'min(700px, calc(var(--visual-viewport-height) * 0.9))',
          scrollPaddingBottom: 52,
        },
      }}
    >
      {({ state }) => (
        <>
          <ModalHeader
            title={t('Review possible duplicates')}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          <Paragraph>
            <Trans>
              Actual found transactions with the same account and amount. Check
              the evidence before merging. Queued pairs only change when you
              apply the queue.
            </Trans>
          </Paragraph>

          {error && (
            <Text role="alert" style={{ color: theme.errorText }}>
              {error}
            </Text>
          )}
          {notice && <Text role="status">{notice}</Text>}
          {!loading && candidates.length > 0 && (
            <View style={{ flexShrink: 0, gap: 8, marginBottom: 12 }}>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <label
                  style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <Trans>Minimum score</Trans>
                  <Input
                    type="number"
                    min={minimumReconciliationScore}
                    max={maximumReconciliationScore}
                    step={1}
                    value={minimumScore}
                    onChange={event =>
                      setMinimumScore(event.currentTarget.value)
                    }
                    disabled={working}
                    style={{ width: 64 }}
                  />
                </label>
                <DialogTrigger>
                  <Button
                    variant="bare"
                    aria-label={t('About minimum score')}
                    style={{ minWidth: 36, minHeight: 36 }}
                  >
                    <SvgInformationCircle width={18} height={18} aria-hidden />
                  </Button>
                  <Popover
                    placement="bottom start"
                    style={{
                      maxWidth: 'min(300px, calc(100vw - 32px))',
                      padding: 12,
                    }}
                  >
                    <Dialog aria-label={t('About minimum score')}>
                      <Trans>
                        A pair must score at least the minimum. For example, a
                        minimum of 84 includes scores of 84 or higher. The score
                        measures matching evidence, not a percentage.
                        Score-based actions still skip pairs that share a
                        transaction with another suggestion or have different
                        import IDs. You can review and queue these pairs
                        manually.
                      </Trans>
                    </Dialog>
                  </Popover>
                </DialogTrigger>
                <Button
                  isDisabled={working || !validThreshold}
                  onPress={queueByScore}
                >
                  <Trans>Queue by score</Trans>
                </Button>
                <Button
                  variant="primary"
                  isDisabled={
                    working ||
                    scoreMatches.length === 0 ||
                    queuedCandidates.length > 0
                  }
                  onPress={() => void applyMerges(scoreMatches, scoreThreshold)}
                >
                  {t('Merge by score ({{count}})', {
                    count: scoreMatches.length,
                  })}
                </Button>
              </View>
              {queuedCandidates.length > 0 && (
                <Text>
                  <Trans>
                    Apply or unqueue the selected pairs before using Merge by
                    score.
                  </Trans>
                </Text>
              )}
            </View>
          )}
          {loading ? (
            <Text role="status" aria-live="polite">
              <Trans>Finding possible duplicates…</Trans>
            </Text>
          ) : candidates.length === 0 ? (
            !working &&
            !error && (
              <Text>
                <Trans>No possible duplicates need review.</Trans>
              </Text>
            )
          ) : (
            <View aria-busy={working} style={{ gap: 12 }}>
              {candidates.map(candidate => {
                const isQueued = queuedCandidateKeys.has(
                  candidate.candidateKey,
                );
                const overlapsQueue =
                  !isQueued &&
                  candidate.transactionIds.some(id =>
                    queuedTransactionIds.has(id),
                  );
                return (
                  <View
                    key={candidate.candidateKey}
                    role="group"
                    style={{
                      border: `1px solid ${theme.tableBorder}`,
                      borderRadius: 6,
                      flexShrink: 0,
                      padding: 12,
                      gap: 8,
                    }}
                  >
                    <SpaceBetween>
                      <FinancialText style={{ fontWeight: 600 }}>
                        {format(candidate.amount, 'financial')}
                      </FinancialText>
                      <Text>
                        <Confidence confidence={candidate.confidence} />{' '}
                        <Trans>Score: {{ score: candidate.score }}</Trans>
                      </Text>
                    </SpaceBetween>
                    <Text>
                      <Trans>
                        Account:{' '}
                        {{
                          account:
                            accounts.find(
                              account => account.id === candidate.accountId,
                            )?.name ?? candidate.accountId,
                        }}
                      </Trans>
                    </Text>
                    {candidate.transactions.map(transaction => (
                      <View key={transaction.id} style={{ gap: 2 }}>
                        <Text style={{ fontWeight: 600 }}>
                          {transaction.date} —{' '}
                          {transaction.payee ??
                            transaction.importedPayee ??
                            t('Unknown payee')}
                        </Text>
                        <Text>
                          {transaction.cleared ? t('Cleared') : t('Uncleared')}
                        </Text>
                        {transaction.importedId && (
                          <Text>
                            <Trans>
                              Import ID: {{ id: transaction.importedId }}
                            </Trans>
                          </Text>
                        )}
                        {transaction.categoryId && (
                          <Text>
                            <Trans>
                              Category:{' '}
                              {{
                                category:
                                  categories.find(
                                    category =>
                                      category.id === transaction.categoryId,
                                  )?.name ?? transaction.categoryId,
                              }}
                            </Trans>
                          </Text>
                        )}
                        {transaction.scheduleId && (
                          <Text>
                            <Trans>Linked to a schedule</Trans>
                          </Text>
                        )}
                        {transaction.notes && <Text>{transaction.notes}</Text>}
                      </View>
                    ))}
                    <View style={{ gap: 2 }}>
                      {candidate.reasons.map(reason => (
                        <Text key={reason}>
                          <Reason reason={reason} />
                        </Text>
                      ))}
                    </View>
                    {overlapsQueue && (
                      <Text>
                        <Trans>Shares a transaction with a queued pair.</Trans>
                      </Text>
                    )}
                    <SpaceBetween
                      style={{
                        justifyContent: 'flex-end',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <Button
                        variant="bare"
                        isDisabled={working || isQueued}
                        onPress={() => void decide(candidate, 'deferred')}
                      >
                        <Trans>Defer</Trans>
                      </Button>
                      <Button
                        variant="bare"
                        isDisabled={working || isQueued}
                        onPress={() => void decide(candidate, 'keep-both')}
                      >
                        <Trans>Keep both</Trans>
                      </Button>
                      <Button
                        isDisabled={working || overlapsQueue}
                        onPress={() => toggleQueue(candidate)}
                      >
                        {isQueued ? t('Unqueue merge') : t('Queue merge')}
                      </Button>
                    </SpaceBetween>
                  </View>
                );
              })}
            </View>
          )}
          <View
            style={{
              position: 'sticky',
              bottom: 10,
              zIndex: 1,
              flexShrink: 0,
              alignItems: 'flex-end',
              marginTop: 12,
              paddingTop: 8,
              borderTop: `1px solid ${theme.tableBorder}`,
              backgroundColor: theme.modalBackground,
            }}
          >
            <Button
              variant="primary"
              isDisabled={working || queuedCandidates.length === 0}
              onPress={() => void applyMerges(queuedCandidates)}
            >
              {t('Merge queued pairs ({{count}})', {
                count: queuedCandidates.length,
              })}
            </Button>
          </View>
        </>
      )}
    </Modal>
  );
}
