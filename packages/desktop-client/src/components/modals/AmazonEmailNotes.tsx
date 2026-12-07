import { useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { send } from '@actual-app/core/platform/client/connection';
import { currencies, getCurrency } from '@actual-app/core/shared/currencies';
import type { AmazonTransaction } from '@actual-app/core/shared/finance/amazon';
import { parseAmazonCsvPurchases } from '@actual-app/core/shared/finance/amazon-csv-purchases';
import type {
  AmazonCsvChargeEstimate,
  AmazonCsvSkippedRows,
} from '@actual-app/core/shared/finance/amazon-csv-purchases';
import { parseAmazonEmailPurchase } from '@actual-app/core/shared/finance/amazon-email-purchases';
import {
  amazonPurchaseTargetFingerprint,
  createAmazonPurchaseNote,
  extractAmazonPurchaseNotes,
  isEligibleAmazonPurchaseTarget,
  sameAmazonPurchaseSource,
  upsertAmazonPurchaseNote,
} from '@actual-app/core/shared/finance/amazon-purchase-notes';
import type { AmazonPurchaseDraft } from '@actual-app/core/shared/finance/amazon-purchase-notes';
import { integerToAmount } from '@actual-app/core/shared/util';

import { FinancialText } from '#components/FinancialText';
import { useFormat } from '#hooks/useFormat';
import { useMetadataPref } from '#hooks/useMetadataPref';

type Entry = {
  id: string;
  name: string;
  draft?: AmazonPurchaseDraft;
  chargeEstimate?: AmazonCsvChargeEstimate;
  error?: string;
  severity?: 'error' | 'warning';
  orderId?: string;
};

type CsvBatchSummary = AmazonCsvSkippedRows & {
  retailOrders: number;
  refunds: number;
};

type Attachment = {
  id: string;
  draft: AmazonPurchaseDraft;
  transaction: AmazonTransaction;
};

export function AmazonEmailNotes({
  transactions,
  accountId,
  eligibleAccountIds,
  onApplied,
}: {
  transactions: AmazonTransaction[];
  accountId?: string;
  eligibleAccountIds?: string[];
  onApplied: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [budgetId] = useMetadataPref('id');
  const { currency } = useFormat();
  const [stagedCsvFiles, setStagedCsvFiles] = useState<File[]>([]);
  const [noRefundCsv, setNoRefundCsv] = useState(false);
  const [showCsvReview, setShowCsvReview] = useState(false);
  const [reviewCurrency, setReviewCurrency] = useState('');
  const csvCurrency = currency.code || reviewCurrency;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [csvBatchSummary, setCsvBatchSummary] =
    useState<CsvBatchSummary | null>(null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [preselected, setPreselected] = useState<Record<string, string>>({});
  const [excludedFromBatch, setExcludedFromBatch] = useState<
    ReadonlySet<string>
  >(new Set());
  const [uncertainFirst, setUncertainFirst] = useState(false);
  const [acknowledged, setAcknowledged] = useState<Record<string, boolean>>({});
  const [localTransactions, setLocalTransactions] = useState(transactions);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attachedCount, setAttachedCount] = useState(0);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const generation = useRef(0);
  const abortRead = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const [isAttaching, setIsAttaching] = useState(false);
  const issueMessages: Record<string, string> = {
    'Invalid CSV syntax.': t('Invalid CSV syntax.'),
    'Duplicate CSV headers.': t('Duplicate CSV headers.'),
    'Unsupported CSV headers.': t('Unsupported CSV headers.'),
    'Invalid order ID, date, or currency.': t(
      'Invalid order ID, date, or currency.',
    ),
    'Invalid product or quantity.': t('Invalid product or quantity.'),
    'Quantity column is missing; assuming one per product row.': t(
      'Quantity column is missing; assuming one per product row.',
    ),
    'Order or shipment status requires manual review.': t(
      'Order or shipment status requires manual review.',
    ),
    'Refund is not completed and was skipped.': t(
      'Refund is not completed and was skipped.',
    ),
    'Invalid refund amount.': t('Invalid refund amount.'),
  };
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(entries.length / 50) - 1),
  );
  const errorCount = entries.filter(entry => entry.severity === 'error').length;
  const warningCount = entries.filter(
    entry => entry.severity === 'warning',
  ).length;
  const reviewEntries = useMemo(
    () =>
      uncertainFirst
        ? [
            ...entries.filter(entry => entry.draft && !preselected[entry.id]),
            ...entries.filter(entry => entry.draft && preselected[entry.id]),
            ...entries.filter(entry => !entry.draft),
          ]
        : entries,
    [entries, preselected, uncertainFirst],
  );
  const firstIssueIndex = reviewEntries.findIndex(entry => entry.severity);

  const accountTransactions = useMemo(
    () =>
      localTransactions.filter(
        item =>
          (!accountId || item.account === accountId) &&
          (!eligibleAccountIds ||
            (!!item.account && eligibleAccountIds.includes(item.account))),
      ),
    [accountId, eligibleAccountIds, localTransactions],
  );
  const accountTransactionsById = useMemo(
    () => new Map(accountTransactions.map(item => [item.id, item])),
    [accountTransactions],
  );
  const selectionCounts = new Map<string, number>();
  const pendingAttachments = entries.flatMap(entry => {
    if (excludedFromBatch.has(entry.id)) return [];
    const transaction = accountTransactionsById.get(selected[entry.id]);
    if (entry.draft && transaction) {
      selectionCounts.set(
        transaction.id,
        (selectionCounts.get(transaction.id) ?? 0) + 1,
      );
    }
    if (!entry.draft?.sourceKey.startsWith('csv:')) return [];
    if (
      !transaction ||
      !isEligibleAmazonPurchaseTarget(transaction) ||
      (needsUnknownAmountAcknowledgment(entry, transaction, preselected) &&
        !acknowledged[entry.id])
    ) {
      return [];
    }
    return [{ id: entry.id, draft: entry.draft, transaction }];
  });
  const hasConflictingSelections = [...selectionCounts.values()].some(
    count => count > 1,
  );

  function stageCsvFiles(files: File[]) {
    if (busy.current || showCsvReview) return;
    if (files.some(file => !/\.csv$/i.test(file.name))) {
      setError(t('Choose extracted CSV files, not the ZIP export.'));
      return;
    }
    setError(null);
    setStagedCsvFiles(previous => {
      const combined = new Map(previous.map(file => [csvFileKey(file), file]));
      for (const file of files) combined.set(csvFileKey(file), file);
      return [...combined.values()];
    });
  }

  async function readFiles(
    files: File[],
    options?: { requireRefundCsv: boolean },
  ) {
    if (busy.current) return;
    setError(null);
    const acceptedExtension = options ? /\.csv$/i : /\.(eml|txt)$/i;
    if (files.some(file => !acceptedExtension.test(file.name))) {
      setError(
        options
          ? t('Choose extracted CSV files, not the ZIP export.')
          : t(
              'Use Amazon CSV exports for CSV files and Amazon emails for EML or TXT files.',
            ),
      );
      return;
    }
    setAttachedCount(0);
    if (
      files.length > 100 ||
      files.reduce((sum, file) => sum + file.size, 0) > 50 * 1024 * 1024
    ) {
      setError(t('Choose at most 100 files totaling 50 MiB.'));
      return;
    }
    busy.current = true;
    const job = ++generation.current;
    const controller = new AbortController();
    abortRead.current = controller;
    setEntries([]);
    setCsvBatchSummary(null);
    setPage(0);
    setSelected({});
    setPreselected({});
    setExcludedFromBatch(new Set());
    setUncertainFirst(false);
    setAcknowledged({});
    const csvFiles: { name: string; contents: string }[] = [];
    for (
      let index = 0;
      index < files.length && generation.current === job;
      index++
    ) {
      const file = files[index];
      const id = `${job}:${index}`;
      setProgress(
        t('Reading {{current}} of {{total}}', {
          current: index + 1,
          total: files.length,
        }),
      );
      try {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error();
        }
        const contents = await file.text();
        if (generation.current !== job) break;
        if (/\.csv$/i.test(file.name)) {
          csvFiles.push({ name: file.name, contents });
          continue;
        }
        const draft = parseAmazonEmailPurchase(contents);
        if (generation.current === job) {
          setEntries(previous => [...previous, { id, name: file.name, draft }]);
        }
      } catch {
        if (generation.current === job) {
          setEntries(previous => [
            ...previous,
            {
              id,
              name: file.name,
              error: /\.csv$/i.test(file.name)
                ? t('Could not read this Amazon CSV (maximum 10 MiB).')
                : t('Could not read this Amazon email (maximum 10 MiB).'),
              severity: 'error',
            },
          ]);
        }
      }
    }
    if (csvFiles.length && generation.current === job) {
      let missingCsvError: string | null = null;
      try {
        const result = await parseAmazonCsvPurchases(csvFiles, {
          signal: controller.signal,
          onProgress: (completed, total) => {
            if (generation.current === job) {
              setProgress(
                t('Processing CSV {{current}} of {{total}}', {
                  current: completed,
                  total,
                }),
              );
            }
          },
        });
        if (generation.current === job) {
          if (options) {
            if (!result.fileKinds.has('orders')) {
              missingCsvError = t(
                'A valid Order History CSV is required. Add it before opening the review.',
              );
            } else if (
              options.requireRefundCsv &&
              !result.fileKinds.has('refunds')
            ) {
              missingCsvError = t(
                'Add a valid Refund Details CSV, or confirm that your export has no refund CSV.',
              );
            }
            if (missingCsvError) throw new Error(missingCsvError);
            setShowCsvReview(true);
          }
          const refunds = result.drafts.filter(draft =>
            draft.sourceKey.endsWith(':refund'),
          ).length;
          const csvEntries = result.drafts.map((draft, index) => ({
            id: `${job}:csv:${index}`,
            name: t('Amazon CSV purchase'),
            draft,
            chargeEstimate: result.chargeEstimates.get(draft.sourceKey),
          }));
          if (accountId) {
            const matches = preselectCsvTransactions(
              csvEntries,
              accountTransactions,
              csvCurrency,
            );
            setSelected(matches);
            setPreselected(matches);
          }
          setCsvBatchSummary({
            ...result.skipped,
            retailOrders: result.drafts.length - refunds,
            refunds,
          });
          setEntries(previous => [
            ...previous,
            ...csvEntries,
            ...[
              ...result.errors.map(issue => ({
                ...issue,
                severity: 'error' as const,
              })),
              ...result.warnings.map(issue => ({
                ...issue,
                severity: 'warning' as const,
              })),
            ].map((issue, index) => ({
              id: `${job}:issue:${index}`,
              name: issue.row
                ? `${issue.file} · ${t('Row')} ${issue.row}`
                : issue.file,
              error:
                issueMessages[issue.message] ??
                t('Could not process this CSV row.'),
              severity: issue.severity,
              orderId: issue.orderId,
            })),
          ]);
        }
      } catch {
        if (generation.current === job) {
          setError(
            missingCsvError ??
              t(
                'Could not process the CSV batch. Check the 50,000-row limit and try again.',
              ),
          );
        }
      }
    }
    if (generation.current === job) {
      busy.current = false;
      abortRead.current = null;
      setProgress(null);
    }
  }

  async function attach(attachments: Attachment[]) {
    if (!budgetId || busy.current || attachments.length === 0) return;
    busy.current = true;
    setIsAttaching(true);
    setError(null);
    const applied: Attachment[] = [];
    try {
      for (const attachment of attachments) {
        const { draft, transaction } = attachment;
        await send('finance/amazon/apply-purchase-note', {
          expectedBudgetId: budgetId,
          expectedTargetFingerprint:
            amazonPurchaseTargetFingerprint(transaction),
          transactionId: transaction.id,
          draft,
        });
        applied.push(attachment);
      }
    } catch {
      const failed = attachments[applied.length];
      setError(
        t(
          'Could not attach order {{order}}. Later selections were not saved. Reopen the review and check the remaining matches.',
          { order: failed.draft.orderId ?? t('unknown') },
        ),
      );
    } finally {
      try {
        if (applied.length > 0) {
          const byTransaction = new Map(
            applied.map(item => [item.transaction.id, item.draft]),
          );
          const appliedIds = new Set(applied.map(item => item.id));
          const consumedSelectionIds = new Set(
            Object.entries(selected)
              .filter(
                ([id, transactionId]) =>
                  appliedIds.has(id) || byTransaction.has(transactionId),
              )
              .map(([id]) => id),
          );
          setLocalTransactions(previous =>
            previous.map(item => {
              const draft = byTransaction.get(item.id);
              return draft
                ? {
                    ...item,
                    notes: upsertAmazonPurchaseNote(item.notes, draft),
                  }
                : item;
            }),
          );
          setEntries(previous =>
            previous.filter(entry => !appliedIds.has(entry.id)),
          );
          setSelected(previous =>
            removeSelections(previous, consumedSelectionIds),
          );
          setPreselected(previous =>
            removeSelections(previous, consumedSelectionIds),
          );
          setAcknowledged(previous =>
            removeSelections(previous, consumedSelectionIds),
          );
          setAttachedCount(previous => previous + applied.length);
          await onApplied();
        }
      } catch {
        setError(previous =>
          [
            previous,
            t(
              'Purchase details were saved, but the account could not refresh. Reopen the review.',
            ),
          ]
            .filter(Boolean)
            .join(' '),
        );
      } finally {
        busy.current = false;
        setIsAttaching(false);
      }
    }
  }

  return (
    <section
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault();
        if (showCsvReview) return;
        const files = [...event.dataTransfer.files];
        if (files.some(file => /\.csv$|\.zip$/i.test(file.name))) {
          stageCsvFiles(files);
        } else {
          void readFiles(files);
        }
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      {showCsvReview ? (
        <>
          <h2>
            <Trans>Review Amazon CSV matches</Trans>
          </h2>
          <button
            type="button"
            disabled={isAttaching}
            onClick={() => {
              setShowCsvReview(false);
              setEntries([]);
              setCsvBatchSummary(null);
              setSelected({});
              setPreselected({});
              setExcludedFromBatch(new Set());
              setUncertainFirst(false);
              setAcknowledged({});
              setError(null);
              setAttachedCount(0);
            }}
          >
            <Trans>Back to files</Trans>
          </button>
        </>
      ) : (
        <>
          <h2>
            <Trans>Attach Amazon purchase details</Trans>
          </h2>
          <p>
            {t(
              'Choose or drop Amazon .eml or raw .txt emails or extracted retail CSV files. Files and unlinked details are not saved.',
            )}
          </p>
          <label>
            <Trans>Amazon emails</Trans>{' '}
            <input
              aria-label={t('Amazon emails')}
              type="file"
              accept=".eml,.txt"
              multiple
              disabled={progress !== null || isAttaching}
              onChange={event => {
                void readFiles([...(event.currentTarget.files ?? [])]);
                event.currentTarget.value = '';
              }}
            />
          </label>
          <label>
            <Trans>Amazon CSV exports</Trans>{' '}
            <input
              aria-label={t('Amazon CSV exports')}
              type="file"
              accept=".csv"
              multiple
              disabled={progress !== null || isAttaching}
              onChange={event => {
                stageCsvFiles([...(event.currentTarget.files ?? [])]);
                event.currentTarget.value = '';
              }}
            />
          </label>
          <p>
            <Trans>
              Unzip the export first. Add Order History.csv and Refund
              Details.csv, including any numbered parts. You can add files one
              at a time. Do not include digital purchases, photos, or other
              files.
            </Trans>
          </p>
          <label>
            <input
              type="checkbox"
              checked={noRefundCsv}
              disabled={progress !== null || isAttaching}
              onChange={event => setNoRefundCsv(event.currentTarget.checked)}
            />{' '}
            <Trans>This export has no refund CSV</Trans>
          </label>
          {!currency.code && (
            <label>
              <Trans>Transaction currency for this review</Trans>{' '}
              <select
                value={reviewCurrency}
                onChange={event => setReviewCurrency(event.currentTarget.value)}
                disabled={progress !== null || isAttaching}
              >
                <option value="">
                  <Trans>Choose the account currency</Trans>
                </option>
                {currencies
                  .filter(item => item.code)
                  .map(item => (
                    <option key={item.code} value={item.code}>
                      {item.code} — {item.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {stagedCsvFiles.length > 0 && (
            <ul>
              {stagedCsvFiles.map(file => (
                <li key={csvFileKey(file)}>
                  {file.name}{' '}
                  <button
                    type="button"
                    disabled={progress !== null || isAttaching}
                    aria-label={t('Remove {{file}}', { file: file.name })}
                    onClick={() =>
                      setStagedCsvFiles(previous =>
                        previous.filter(item => item !== file),
                      )
                    }
                  >
                    <Trans>Remove</Trans>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            disabled={
              progress !== null ||
              isAttaching ||
              !csvCurrency ||
              stagedCsvFiles.length < (noRefundCsv ? 1 : 2)
            }
            onClick={() =>
              void readFiles(stagedCsvFiles, { requireRefundCsv: !noRefundCsv })
            }
          >
            <Trans>Upload and review</Trans>
          </button>
        </>
      )}
      {showCsvReview && (
        <p>
          <Trans>
            Retail CSV totals are estimates, not verified charges. Check the
            preselected matches before attaching purchase details. Review any
            replacement of a previously attached basket.
          </Trans>
        </p>
      )}
      {progress && (
        <output>
          {progress}{' '}
          <button
            type="button"
            onClick={() => {
              generation.current++;
              abortRead.current?.abort();
              abortRead.current = null;
              busy.current = false;
              setProgress(null);
            }}
          >
            <Trans>Cancel</Trans>
          </button>
        </output>
      )}
      {error && <p role="alert">{error}</p>}
      {csvBatchSummary && (
        <output>
          <div>
            {t(
              'Ready for review: retail orders {{retailOrders}}, refunds {{refunds}}.',
              {
                retailOrders: csvBatchSummary.retailOrders,
                refunds: csvBatchSummary.refunds,
              },
            )}
          </div>
          <div>
            {t(
              'Skipped rows: {{cancelled}} cancelled, {{zeroQuantity}} zero quantity and {{incompleteRefunds}} incomplete refunds.',
              {
                cancelled: csvBatchSummary.cancelledRetailRows,
                zeroQuantity: csvBatchSummary.zeroQuantityRetailRows,
                incompleteRefunds: csvBatchSummary.incompleteRefundRows,
              },
            )}
          </div>
        </output>
      )}
      {firstIssueIndex >= 0 && (
        <output>
          {t('{{errors}} errors and {{warnings}} warnings in this import.', {
            errors: errorCount,
            warnings: warningCount,
          })}{' '}
          <button
            type="button"
            onClick={() => setPage(Math.floor(firstIssueIndex / 50))}
          >
            <Trans>View import issues</Trans>
          </button>
        </output>
      )}
      {entries.some(entry => entry.draft) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <label>
            <Trans>Search payee, amount or notes</Trans>{' '}
            <input
              value={search}
              onChange={event => setSearch(event.currentTarget.value)}
            />
          </label>
          <label>
            <Trans>From date</Trans>{' '}
            <input
              type="date"
              value={fromDate}
              onChange={event => setFromDate(event.currentTarget.value)}
            />
          </label>
          <label>
            <Trans>To date</Trans>{' '}
            <input
              type="date"
              value={toDate}
              onChange={event => setToDate(event.currentTarget.value)}
            />
          </label>
        </div>
      )}
      {entries.length > 50 && (
        <div>
          <button
            type="button"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
          >
            <Trans>Previous page</Trans>
          </button>{' '}
          {t('Page {{current}} of {{total}}', {
            current: currentPage + 1,
            total: Math.ceil(entries.length / 50),
          })}{' '}
          <button
            type="button"
            disabled={(currentPage + 1) * 50 >= entries.length}
            onClick={() => setPage(currentPage + 1)}
          >
            <Trans>Next page</Trans>
          </button>
        </div>
      )}
      {csvBatchSummary && (
        <div>
          <label>
            <input
              type="checkbox"
              checked={uncertainFirst}
              disabled={isAttaching}
              onChange={event => {
                setUncertainFirst(event.currentTarget.checked);
                setPage(0);
              }}
            />{' '}
            <Trans>Show uncertain matches first</Trans>
          </label>{' '}
          <button
            type="button"
            disabled={
              !budgetId ||
              isAttaching ||
              progress !== null ||
              pendingAttachments.length === 0 ||
              hasConflictingSelections
            }
            onClick={() => void attach(pendingAttachments)}
          >
            {t('Attach selected ({{count}})', {
              count: pendingAttachments.length,
            })}
          </button>{' '}
          <Trans>Applies to selections on all review pages.</Trans>
          {hasConflictingSelections && (
            <div role="alert">
              <Trans>
                Choose a different transaction for each selected purchase.
              </Trans>
            </div>
          )}
        </div>
      )}
      {attachedCount > 0 && (
        <output>
          {t('Attachments saved: {{count}}', { count: attachedCount })}
        </output>
      )}
      {reviewEntries
        .slice(currentPage * 50, (currentPage + 1) * 50)
        .map(entry => {
          const draft = entry.draft;
          const isCsv = draft?.sourceKey.startsWith('csv:');
          const transactionCurrency = isCsv ? csvCurrency : currency.code;
          const linked = draft
            ? localTransactions.filter(
                item =>
                  (!accountId || item.account === accountId) &&
                  extractAmazonPurchaseNotes(item.notes ?? '').some(note =>
                    sameAmazonPurchaseSource(note.sourceKey, draft.sourceKey),
                  ),
              )
            : [];
          const options = accountTransactions.filter(
            item =>
              isEligibleAmazonPurchaseTarget(item) &&
              (linked.length === 0 ||
                (linked.length === 1 && linked[0].id === item.id)) &&
              (item.id === selected[entry.id] ||
                ((!fromDate || item.date >= fromDate) &&
                  (!toDate || item.date <= toDate) &&
                  `${item.account ?? ''} ${item.payee_name ?? ''} ${item.imported_payee ?? ''} ${formatEmailAmount(item.amount, transactionCurrency, '')} ${item.notes ?? ''}`
                    .toLowerCase()
                    .includes(search.toLowerCase()))),
          );
          const signedAmount =
            draft?.amount == null
              ? null
              : draft.sourceKey.endsWith(':refund')
                ? draft.amount
                : -draft.amount;
          const eventDate = draft?.date;
          const suggested = isCsv
            ? rankCsvTransactions(
                entry,
                options,
                transactionCurrency,
                Boolean(search || fromDate || toDate),
              ).map(item => item.transaction)
            : signedAmount !== null &&
                draft?.currency === currency.code &&
                eventDate
              ? options
                  .filter(
                    item =>
                      item.amount === signedAmount &&
                      /amazon|amzn/i.test(
                        `${item.payee_name ?? ''} ${item.imported_payee ?? ''}`,
                      ) &&
                      Math.abs(Date.parse(item.date) - Date.parse(eventDate)) <=
                        7 * 86400000,
                  )
                  .sort(
                    (left, right) =>
                      Math.abs(Date.parse(left.date) - Date.parse(eventDate)) -
                      Math.abs(Date.parse(right.date) - Date.parse(eventDate)),
                  )
              : [];
          const chosen = options.find(item => item.id === selected[entry.id]);
          const displayedSuggestions = isCsv
            ? [
                ...(chosen ? [chosen] : []),
                ...suggested.filter(item => item.id !== chosen?.id),
              ].slice(0, 5)
            : suggested;
          const requiresAcknowledgment = chosen
            ? needsUnknownAmountAcknowledgment(entry, chosen, preselected)
            : false;
          const includedInBatch = !excludedFromBatch.has(entry.id);
          return (
            <article
              key={entry.id}
              style={{
                border: '1px solid',
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                overflowWrap: 'anywhere',
              }}
            >
              <strong>{entry.name}</strong>
              {entry.error && <p role="alert">{entry.error}</p>}
              {draft && (
                <>
                  <div>{draft.summary}</div>
                  {draft.orderId &&
                    entries
                      .filter(
                        item => item.severity && item.orderId === draft.orderId,
                      )
                      .slice(0, 3)
                      .map(item => (
                        <p key={item.id}>
                          {item.name}: {item.error}
                        </p>
                      ))}
                  {draft.summaryTruncated && (
                    <p>
                      <Trans>
                        Purchase details were shortened for this preview.
                      </Trans>
                    </p>
                  )}
                  {linked.length > 0 && (
                    <p>
                      {t('Already attached to: {{transactions}}', {
                        transactions: linked
                          .map(
                            item =>
                              `${item.date} ${item.payee_name ?? item.imported_payee ?? item.id}`,
                          )
                          .join(', '),
                      })}
                    </p>
                  )}
                  <div>
                    <Trans>Order</Trans>: {draft.orderId ?? t('Unknown')} ·{' '}
                    <Trans>Event date</Trans>: {draft.date ?? t('Unknown')}
                  </div>
                  <FinancialText>
                    {entry.chargeEstimate
                      ? t('Estimated Amazon total: {{amount}}', {
                          amount: formatEmailAmount(
                            entry.chargeEstimate.amount,
                            draft.currency,
                            t('unknown currency'),
                          ),
                        })
                      : draft.amount === null
                        ? t('Amount unknown')
                        : formatEmailAmount(
                            draft.amount,
                            draft.currency,
                            t('unknown currency'),
                          )}
                  </FinancialText>
                  <label>
                    <Trans>Choose a transaction</Trans>{' '}
                    <select
                      value={selected[entry.id] ?? ''}
                      disabled={isAttaching || progress !== null}
                      onChange={event => {
                        const value = event.currentTarget.value;
                        setSelected(previous => ({
                          ...previous,
                          [entry.id]: value,
                        }));
                        setPreselected(previous =>
                          removeSelections(previous, new Set([entry.id])),
                        );
                        setAcknowledged(previous =>
                          removeSelections(previous, new Set([entry.id])),
                        );
                      }}
                    >
                      <option value="">
                        <Trans>Select transaction</Trans>
                      </option>
                      {displayedSuggestions.length > 0 && (
                        <optgroup label={t('Possible matches')}>
                          {displayedSuggestions.map(item => (
                            <option key={item.id} value={item.id}>
                              {item.date} ·{' '}
                              {formatEmailAmount(
                                item.amount,
                                transactionCurrency,
                                '',
                              )}{' '}
                              · {item.payee_name ?? item.imported_payee ?? ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {!isCsv && (
                        <optgroup label={t('All transactions')}>
                          {options.map(item => (
                            <option key={item.id} value={item.id}>
                              {item.date} ·{' '}
                              {formatEmailAmount(
                                item.amount,
                                currency.code,
                                '',
                              )}{' '}
                              · {item.payee_name ?? item.imported_payee ?? ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </label>
                  {isCsv && displayedSuggestions.length === 0 && (
                    <p>
                      <Trans>
                        No nearby match. Use the payee, amount or date filters
                        to search this account.
                      </Trans>
                    </p>
                  )}
                  {isCsv && (
                    <div>
                      {preselected[entry.id]
                        ? t('Strong match')
                        : chosen
                          ? t('Manually selected')
                          : t('Needs review')}
                    </div>
                  )}
                  {chosen && (
                    <>
                      {isCsv && (
                        <label>
                          <input
                            type="checkbox"
                            checked={includedInBatch}
                            disabled={isAttaching || progress !== null}
                            onChange={event => {
                              const checked = event.currentTarget.checked;
                              setExcludedFromBatch(previous => {
                                const next = new Set(previous);
                                if (checked) next.delete(entry.id);
                                else next.add(entry.id);
                                return next;
                              });
                            }}
                          />{' '}
                          <Trans>Include in batch</Trans>
                        </label>
                      )}
                      <div>
                        <Trans>Existing notes</Trans>
                      </div>
                      <pre style={{ whiteSpace: 'pre-wrap' }}>
                        {chosen.notes ?? t('None')}
                      </pre>
                      <div>
                        <Trans>Purchase details to add or update</Trans>
                      </div>
                      <pre style={{ whiteSpace: 'pre-wrap' }}>
                        {createAmazonPurchaseNote(draft)}
                      </pre>
                      {requiresAcknowledgment && (
                        <label>
                          <input
                            type="checkbox"
                            checked={!!acknowledged[entry.id]}
                            disabled={isAttaching || progress !== null}
                            onChange={event => {
                              const checked = event.currentTarget.checked;
                              setAcknowledged(previous => ({
                                ...previous,
                                [entry.id]: checked,
                              }));
                            }}
                          />
                          <Trans>
                            I understand the amount or currency is unknown.
                          </Trans>
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={
                          isAttaching ||
                          progress !== null ||
                          !budgetId ||
                          (selectionCounts.get(chosen.id) ?? 0) +
                            Number(!includedInBatch) >
                            1 ||
                          (requiresAcknowledgment && !acknowledged[entry.id])
                        }
                        onClick={() =>
                          void attach([
                            { id: entry.id, draft, transaction: chosen },
                          ])
                        }
                      >
                        <Trans>Attach purchase details</Trans>
                      </button>
                    </>
                  )}
                </>
              )}
            </article>
          );
        })}
    </section>
  );
}

function removeSelections<T>(
  values: Record<string, T>,
  removed: ReadonlySet<string>,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(values).filter(([id]) => !removed.has(id)),
  );
}

function csvFileKey(file: File) {
  return JSON.stringify([file.name, file.size, file.lastModified]);
}

function isAmazonPayee(transaction: AmazonTransaction) {
  return /amazon|amzn/i.test(
    `${transaction.payee_name ?? ''} ${transaction.imported_payee ?? ''}`,
  );
}

function expectedCsvCharge(entry: Entry, currencyCode: string): number | null {
  const draft = entry.draft;
  if (!draft || draft.currency !== currencyCode) return null;
  const amount = draft.amount ?? entry.chargeEstimate?.amount;
  if (amount == null) return null;
  return draft.sourceKey.endsWith(':refund') ? amount : -amount;
}

function rankCsvTransactions(
  entry: Entry,
  transactions: readonly AmazonTransaction[],
  currencyCode: string,
  manualSearch = false,
) {
  const expectedCharge = expectedCsvCharge(entry, currencyCode);
  const shipmentDates = entry.chargeEstimate?.shipmentDates ?? [];
  const matchingDates = (
    shipmentDates.length > 0
      ? shipmentDates
      : entry.draft?.date
        ? [entry.draft.date]
        : []
  ).map(date => Date.parse(date));
  const isRefund = entry.draft?.sourceKey.endsWith(':refund');
  return transactions
    .flatMap(transaction => {
      if (isRefund ? transaction.amount <= 0 : transaction.amount >= 0) {
        return [];
      }
      const date = Date.parse(transaction.date);
      const distance = matchingDates.reduce(
        (nearest, matchDate) =>
          Math.min(nearest, Math.abs(date - matchDate) / 86400000),
        Infinity,
      );
      const amazon = isAmazonPayee(transaction);
      if (!manualSearch && (!amazon || distance > 14)) return [];
      return [
        {
          transaction,
          distance,
          amazon,
          exact: expectedCharge === transaction.amount,
          amountDifference:
            expectedCharge === null
              ? 0
              : Math.abs(transaction.amount - expectedCharge),
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        Number(b.amazon) - Number(a.amazon) ||
        a.distance - b.distance ||
        a.amountDifference - b.amountDifference ||
        a.transaction.id.localeCompare(b.transaction.id),
    );
}

function needsUnknownAmountAcknowledgment(
  entry: Entry,
  transaction: AmazonTransaction,
  preselected: Readonly<Record<string, string>>,
) {
  if (entry.draft?.amount != null && entry.draft.currency !== null) {
    return false;
  }
  return preselected[entry.id] !== transaction.id;
}

function preselectCsvTransactions(
  entries: readonly Entry[],
  transactions: readonly AmazonTransaction[],
  currencyCode: string,
): Record<string, string> {
  const attachedSources = new Set<string>();
  const occupiedTransactions = new Set<string>();
  const transactionsByAmount = new Map<number, AmazonTransaction[]>();
  for (const transaction of transactions) {
    for (const note of extractAmazonPurchaseNotes(transaction.notes ?? '')) {
      attachedSources.add(note.sourceKey);
      occupiedTransactions.add(transaction.id);
    }
    if (
      !isEligibleAmazonPurchaseTarget({
        ...transaction,
        reconciled: false,
        is_parent: false,
      }) ||
      !isAmazonPayee(transaction)
    ) {
      continue;
    }
    const sameAmount = transactionsByAmount.get(transaction.amount);
    if (sameAmount) sameAmount.push(transaction);
    else transactionsByAmount.set(transaction.amount, [transaction]);
  }
  const contenderCounts = new Map<string, number>();
  const selections = entries.flatMap(entry => {
    const amount = expectedCsvCharge(entry, currencyCode);
    if (
      amount === null ||
      !entry.draft ||
      attachedSources.has(entry.draft.sourceKey)
    ) {
      return [];
    }
    const contenders = rankCsvTransactions(
      entry,
      transactionsByAmount.get(amount) ?? [],
      currencyCode,
    ).filter(
      match =>
        match.exact &&
        match.distance <= 7 &&
        entry.draft?.date &&
        Date.parse(match.transaction.date) >=
          Date.parse(entry.draft.date) - 86400000,
    );
    for (const { transaction } of contenders) {
      contenderCounts.set(
        transaction.id,
        (contenderCounts.get(transaction.id) ?? 0) + 1,
      );
    }
    if (
      contenders.length !== 1 ||
      entry.draft.summaryTruncated ||
      (entry.draft.amount === null && !entry.chargeEstimate?.canPreselect) ||
      hasSeparateShipmentCharges(entry.chargeEstimate, transactionsByAmount) ||
      !isEligibleAmazonPurchaseTarget(contenders[0].transaction) ||
      occupiedTransactions.has(contenders[0].transaction.id)
    ) {
      return [];
    }
    return [[entry.id, contenders[0].transaction.id] as const];
  });
  return Object.fromEntries(
    selections.filter(
      ([, transactionId]) => contenderCounts.get(transactionId) === 1,
    ),
  );
}

function hasSeparateShipmentCharges(
  estimate: AmazonCsvChargeEstimate | undefined,
  transactionsByAmount: ReadonlyMap<number, readonly AmazonTransaction[]>,
) {
  if (!estimate || estimate.shipments.length < 2) return false;
  const matchedIds = new Set<string>();
  for (const shipment of estimate.shipments) {
    const shipmentDate = Date.parse(shipment.date);
    const hits = (transactionsByAmount.get(-shipment.amount) ?? []).filter(
      transaction =>
        Math.abs(Date.parse(transaction.date) - shipmentDate) <= 3 * 86400000,
    );
    if (hits.length === 0) return false;
    for (const transaction of hits) matchedIds.add(transaction.id);
  }
  return matchedIds.size >= estimate.shipments.length;
}

function formatEmailAmount(
  amount: number,
  currencyCode: string | null,
  unknown: string,
): string {
  const currency = currencyCode ? getCurrency(currencyCode) : null;
  const places =
    currency && currency.code === currencyCode ? currency.decimalPlaces : 2;
  const formatted = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  }).format(integerToAmount(amount, places));
  return `${formatted} ${currencyCode ?? unknown}`;
}
