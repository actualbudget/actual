import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { send } from '@actual-app/core/platform/client/connection';
import { getCurrency } from '@actual-app/core/shared/currencies';
import type { AmazonTransaction } from '@actual-app/core/shared/finance/amazon';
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
  error?: string;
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
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [acknowledged, setAcknowledged] = useState<Record<string, boolean>>({});
  const [localTransactions, setLocalTransactions] = useState(transactions);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const generation = useRef(0);
  const busy = useRef(false);
  const [isAttaching, setIsAttaching] = useState(false);

  async function readFiles(files: File[]) {
    if (busy.current) return;
    setError(null);
    if (
      files.length > 100 ||
      files.reduce((sum, file) => sum + file.size, 0) > 50 * 1024 * 1024
    ) {
      setError(t('Choose at most 100 files totaling 50 MiB.'));
      return;
    }
    busy.current = true;
    const job = ++generation.current;
    setEntries([]);
    setSelected({});
    setAcknowledged({});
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
        if (!/\.(eml|txt)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
          throw new Error();
        }
        const draft = parseAmazonEmailPurchase(await file.text());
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
              error: t('Could not read this Amazon email (maximum 10 MiB).'),
            },
          ]);
        }
      }
    }
    if (generation.current === job) {
      busy.current = false;
      setProgress(null);
    }
  }

  async function attach(
    id: string,
    draft: AmazonPurchaseDraft,
    transaction: AmazonTransaction,
  ) {
    if (!budgetId || busy.current) return;
    busy.current = true;
    setIsAttaching(true);
    setError(null);
    try {
      await send('finance/amazon/apply-purchase-note', {
        expectedBudgetId: budgetId,
        expectedTargetFingerprint: amazonPurchaseTargetFingerprint(transaction),
        transactionId: transaction.id,
        draft,
      });
      setLocalTransactions(previous =>
        previous.map(item =>
          item.id === transaction.id
            ? { ...item, notes: upsertAmazonPurchaseNote(item.notes, draft) }
            : item,
        ),
      );
      setEntries(previous => previous.filter(entry => entry.id !== id));
      setSelected({});
      setAcknowledged({});
      await onApplied();
    } catch {
      setError(
        t(
          'The transaction changed or could not be updated. Reopen this review and try again.',
        ),
      );
    } finally {
      busy.current = false;
      setIsAttaching(false);
    }
  }

  return (
    <section
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault();
        void readFiles([...event.dataTransfer.files]);
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <h2>
        <Trans>Attach email purchase details</Trans>
      </h2>
      <p>
        {t(
          'Choose or drop Amazon .eml or raw .txt emails. Files and unlinked details are not saved.',
        )}
      </p>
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
      {progress && (
        <output>
          {progress}{' '}
          <button
            type="button"
            onClick={() => {
              generation.current++;
              busy.current = false;
              setProgress(null);
            }}
          >
            <Trans>Cancel</Trans>
          </button>
        </output>
      )}
      {error && <p role="alert">{error}</p>}
      {entries.some(entry => entry.draft) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <label>
            <Trans>Search account or payee</Trans>{' '}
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
      {entries.map(entry => {
        const draft = entry.draft;
        const linked = draft
          ? localTransactions.filter(
              item =>
                (!accountId || item.account === accountId) &&
                extractAmazonPurchaseNotes(item.notes ?? '').some(note =>
                  sameAmazonPurchaseSource(note.sourceKey, draft.sourceKey),
                ),
            )
          : [];
        const options = localTransactions.filter(
          item =>
            (!accountId || item.account === accountId) &&
            (!eligibleAccountIds ||
              (!!item.account && eligibleAccountIds.includes(item.account))) &&
            isEligibleAmazonPurchaseTarget(item) &&
            (linked.length === 0 ||
              (linked.length === 1 && linked[0].id === item.id)) &&
            (!fromDate || item.date >= fromDate) &&
            (!toDate || item.date <= toDate) &&
            `${item.account ?? ''} ${item.payee_name ?? ''} ${item.imported_payee ?? ''}`
              .toLowerCase()
              .includes(search.toLowerCase()),
        );
        const signedAmount =
          draft?.amount == null
            ? null
            : draft.sourceKey.endsWith(':refund')
              ? draft.amount
              : -draft.amount;
        const eventDate = draft?.date;
        const suggested =
          signedAmount !== null &&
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
        const transaction = options.find(
          item => item.id === selected[entry.id],
        );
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
                {draft.summaryTruncated && (
                  <p>
                    <Trans>
                      The email subject was shortened for this preview.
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
                  {draft.amount === null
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
                    }}
                  >
                    <option value="">
                      <Trans>Select transaction</Trans>
                    </option>
                    {suggested.length > 0 && (
                      <optgroup label={t('Possible matches')}>
                        {suggested.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.date} ·{' '}
                            {formatEmailAmount(item.amount, currency.code, '')}{' '}
                            · {item.payee_name ?? item.imported_payee ?? ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label={t('All transactions')}>
                      {options.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.date} ·{' '}
                          {formatEmailAmount(item.amount, currency.code, '')} ·{' '}
                          {item.payee_name ?? item.imported_payee ?? ''}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>
                {transaction && (
                  <>
                    <div>
                      <Trans>Existing notes</Trans>
                    </div>
                    <pre style={{ whiteSpace: 'pre-wrap' }}>
                      {transaction.notes ?? t('None')}
                    </pre>
                    <div>
                      <Trans>Purchase details to add or update</Trans>
                    </div>
                    <pre style={{ whiteSpace: 'pre-wrap' }}>
                      {createAmazonPurchaseNote(draft)}
                    </pre>
                    {(draft.amount === null || draft.currency === null) && (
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
                        ((draft.amount === null || draft.currency === null) &&
                          !acknowledged[entry.id])
                      }
                      onClick={() => void attach(entry.id, draft, transaction)}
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
