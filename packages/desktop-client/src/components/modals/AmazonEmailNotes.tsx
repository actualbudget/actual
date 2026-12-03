import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { send } from '@actual-app/core/platform/client/connection';
import { getCurrency } from '@actual-app/core/shared/currencies';
import type { AmazonTransaction } from '@actual-app/core/shared/finance/amazon';
import { parseAmazonEmailPurchase } from '@actual-app/core/shared/finance/amazon-email-purchases';
import {
  amazonPurchaseTargetFingerprint,
  createAmazonPurchaseNote,
  upsertAmazonPurchaseNote,
} from '@actual-app/core/shared/finance/amazon-purchase-notes';
import type { AmazonPurchaseDraft } from '@actual-app/core/shared/finance/amazon-purchase-notes';
import { integerToAmount } from '@actual-app/core/shared/util';

import { FinancialText } from '#components/FinancialText';
import { useFormat } from '#hooks/useFormat';
import { useMetadataPref } from '#hooks/useMetadataPref';

type Entry = { name: string; draft?: AmazonPurchaseDraft; error?: string };

export function AmazonEmailNotes({
  transactions,
  accountId,
  onApplied,
}: {
  transactions: AmazonTransaction[];
  accountId?: string;
  onApplied: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [budgetId] = useMetadataPref('id');
  const { currency } = useFormat();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState<Record<number, string>>({});
  const [acknowledged, setAcknowledged] = useState<Record<number, boolean>>({});
  const [localTransactions, setLocalTransactions] = useState(transactions);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const cancelled = useRef(false);

  async function readFiles(files: File[]) {
    setError(null);
    if (
      files.length > 100 ||
      files.reduce((sum, file) => sum + file.size, 0) > 50 * 1024 * 1024
    ) {
      setError(t('Choose at most 100 files totaling 50 MiB.'));
      return;
    }
    cancelled.current = false;
    setEntries([]);
    setSelected({});
    setAcknowledged({});
    for (let index = 0; index < files.length && !cancelled.current; index++) {
      const file = files[index];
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
        if (!cancelled.current) {
          setEntries(previous => [...previous, { name: file.name, draft }]);
        }
      } catch {
        if (!cancelled.current) {
          setEntries(previous => [
            ...previous,
            {
              name: file.name,
              error: t('Could not read this Amazon email (maximum 10 MiB).'),
            },
          ]);
        }
      }
    }
    setProgress(null);
  }

  async function attach(
    index: number,
    draft: AmazonPurchaseDraft,
    transaction: AmazonTransaction,
  ) {
    if (!budgetId) return;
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
      setEntries(previous =>
        previous.filter((_, entryIndex) => entryIndex !== index),
      );
      setSelected({});
      setAcknowledged({});
      await onApplied();
    } catch {
      setError(
        t(
          'The transaction changed or could not be updated. Reopen this review and try again.',
        ),
      );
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
        disabled={progress !== null}
        onChange={event => {
          void readFiles([...(event.currentTarget.files ?? [])]);
          event.currentTarget.value = '';
        }}
      />
      {progress && (
        <div>
          {progress}{' '}
          <button
            type="button"
            onClick={() => {
              cancelled.current = true;
            }}
          >
            <Trans>Cancel</Trans>
          </button>
        </div>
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
      {entries.map((entry, index) => {
        const draft = entry.draft;
        const options = localTransactions.filter(
          item =>
            (!accountId || item.account === accountId) &&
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
            ? options.filter(
                item =>
                  item.amount === signedAmount &&
                  Math.abs(Date.parse(item.date) - Date.parse(eventDate)) <=
                    7 * 86400000,
              )
            : [];
        const transaction = options.find(item => item.id === selected[index]);
        return (
          <article
            key={`${entry.name}-${index}`}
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
                    value={selected[index] ?? ''}
                    onChange={event => {
                      const value = event.currentTarget.value;
                      setSelected(previous => ({
                        ...previous,
                        [index]: value,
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
                          checked={!!acknowledged[index]}
                          onChange={event => {
                            const checked = event.currentTarget.checked;
                            setAcknowledged(previous => ({
                              ...previous,
                              [index]: checked,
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
                        (draft.amount === null || draft.currency === null) &&
                        !acknowledged[index]
                      }
                      onClick={() => void attach(index, draft, transaction)}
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
