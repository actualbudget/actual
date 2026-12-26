import React, { useState } from 'react';
import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Block } from '@actual-app/components/block';
import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import type { PeaSummaryResponse } from '@actual-app/core/server/pea/app';
import {
  parsePeaConfig,
  peaAccountIdPref,
  peaQuotesUrlPref,
  peaSecuritiesPref,
} from '@actual-app/core/shared/pea/config';
import type { PeaConfigErrorCode } from '@actual-app/core/shared/pea/config';
import type {
  PeaParseErrorCode,
  PeaQuote,
  PeaSummary,
} from '@actual-app/core/shared/pea/types';
import type { PeaWidget } from '@actual-app/core/types/models';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';

import { AnimatedRefresh } from '#components/AnimatedRefresh';
import { FinancialText } from '#components/FinancialText';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { ReportCard } from '#components/reports/ReportCard';
import { ReportCardName } from '#components/reports/ReportCardName';
import { useFormat } from '#hooks/useFormat';
import { usePayeesById } from '#hooks/usePayees';
import { useSyncedPref } from '#hooks/useSyncedPref';

import {
  peaAllocationRows,
  peaGlobalResult,
  peaMalformedReasonCounts,
  peaRealizedResults,
  peaSecuritiesValue,
  peaSign,
} from './peaDisplay';
import { fetchPeaQuotes } from './peaQuotes';
import type { PeaQuoteFailure, PeaQuoteFailureReason } from './peaQuotes';

// PEA tracking card (fork). One widget showing the whole PEA summary,
// mirroring the Grist "Suivi du PEA" dashboard: headline figures,
// control equation, allocation, open positions, realized results,
// cash, dividends and malformed transactions.
//
// Quotes come from the user-configured quotes proxy (see peaQuotes.ts):
// only tickers are sent, failures flag the affected line, and totals
// that need quotes are shown as unavailable rather than valued at
// average cost. Quotes refresh on open, from the header button and
// every five minutes while the dashboard is visible; the previous
// quotes stay on screen while a refetch is in flight.

const QUOTES_REFETCH_INTERVAL_MS = 5 * 60 * 1000;

export function usePeaSummary(quotes?: Record<string, PeaQuote>) {
  return useQuery({
    queryKey: ['pea', 'summary', quotes ?? null],
    queryFn: async (): Promise<PeaSummaryResponse> => {
      return await send('pea-get-summary', { quotes });
    },
    placeholderData: keepPreviousData,
  });
}

export function usePeaQuotes() {
  const [accountIdPref] = useSyncedPref(peaAccountIdPref);
  const [securitiesPref] = useSyncedPref(peaSecuritiesPref);
  const [quotesUrlPref] = useSyncedPref(peaQuotesUrlPref);
  const config = parsePeaConfig({
    accountId: accountIdPref,
    securities: securitiesPref,
    quotesUrl: quotesUrlPref,
  }).config;
  const { securities, quotesUrl } = config;

  const query = useQuery({
    queryKey: [
      'pea',
      'quotes',
      quotesUrl,
      securities.map(security => `${security.payeeId}:${security.ticker}`),
    ],
    queryFn: async () => {
      if (!quotesUrl) {
        throw new Error('Quotes proxy URL is not configured');
      }
      return await fetchPeaQuotes(securities, quotesUrl);
    },
    enabled: quotesUrl != null && securities.length > 0,
    refetchInterval: QUOTES_REFETCH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
    retry: false,
  });

  return { query, config };
}

type PeaCardProps = {
  widgetId: string;
  isEditing?: boolean;
  meta?: PeaWidget['meta'];
  onMetaChange: (newMeta: PeaWidget['meta']) => void;
};

export function PeaCard({
  widgetId,
  isEditing,
  meta = {},
  onMetaChange,
}: PeaCardProps) {
  const { t } = useTranslation();
  const [nameMenuOpen, setNameMenuOpen] = useState(false);
  const { query: quotesQuery, config } = usePeaQuotes();
  const summaryQuery = usePeaSummary(quotesQuery.data?.quotesByPayeeId);
  const { data: payeesById = {} } = usePayeesById();

  const quotesEnabled =
    config.quotesUrl != null && config.securities.length > 0;
  const isRefreshing = quotesQuery.isFetching || summaryQuery.isFetching;
  const refresh = () => {
    if (quotesEnabled) {
      void quotesQuery.refetch();
    }
    void summaryQuery.refetch();
  };

  const payeeName = (payeeId: string) =>
    payeesById[payeeId]?.name ?? t('Unknown payee');

  return (
    <ReportCard
      widgetId={widgetId}
      isEditing={isEditing}
      disableClick={nameMenuOpen}
      onRename={() => setNameMenuOpen(true)}
    >
      <View
        style={{
          flex: 1,
          padding: 20,
          overflowY: 'auto',
          height: '100%',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
          }}
        >
          <ReportCardName
            name={meta?.name || t('PEA tracking')}
            isEditing={nameMenuOpen}
            onChange={newName => {
              onMetaChange({ ...meta, name: newName });
              setNameMenuOpen(false);
            }}
            onClose={() => setNameMenuOpen(false)}
          />
          <Button
            variant="bare"
            aria-label={t('Refresh quotes')}
            isDisabled={isRefreshing}
            onPress={refresh}
          >
            <AnimatedRefresh
              animating={isRefreshing}
              iconStyle={{ color: theme.pageTextSubdued }}
            />
          </Button>
        </View>
        {summaryQuery.isPending ? (
          <LoadingIndicator />
        ) : summaryQuery.isError ? (
          <Block style={{ color: theme.errorText, marginTop: 10 }}>
            <Trans>The PEA summary could not be loaded.</Trans>
          </Block>
        ) : (
          <PeaCardContent
            data={summaryQuery.data}
            payeeName={payeeName}
            quoteFailures={quotesQuery.data?.failures ?? []}
          />
        )}
      </View>
    </ReportCard>
  );
}

function PeaCardContent({
  data,
  payeeName,
  quoteFailures,
}: {
  data: PeaSummaryResponse;
  payeeName: (payeeId: string) => string;
  quoteFailures: PeaQuoteFailure[];
}) {
  const { t } = useTranslation();

  return (
    <View style={{ gap: 16, marginTop: 10 }}>
      {data.configErrors.length > 0 && (
        <View style={{ gap: 2 }}>
          <Block style={{ color: theme.warningText, fontWeight: 600 }}>
            <Trans>PEA configuration problems</Trans>
          </Block>
          {data.configErrors.map((error, index) => (
            <Block
              key={`${error.code}-${index}`}
              style={{ color: theme.warningText, fontSize: 12 }}
            >
              {configErrorLabel(error.code, t)}
              {error.detail ? ` (${error.detail})` : ''}
            </Block>
          ))}
        </View>
      )}

      {!data.configured ? (
        <Block style={{ color: theme.pageTextSubdued }}>
          <Trans>
            No PEA account is configured yet. Choose the PEA account and map its
            payees to tickers in the settings to see the summary here.
          </Trans>
        </Block>
      ) : data.accountMissing || !data.summary ? (
        <Block style={{ color: theme.pageTextSubdued }}>
          {data.account?.closed
            ? t('The configured PEA account ({{name}}) is closed.', {
                name: data.account.name,
              })
            : t(
                'The configured PEA account no longer exists. Choose another account in the settings.',
              )}
        </Block>
      ) : (
        <PeaSummaryContent
          data={data}
          summary={data.summary}
          payeeName={payeeName}
          quoteFailures={quoteFailures}
        />
      )}
    </View>
  );
}

function PeaSummaryContent({
  data,
  summary,
  payeeName,
  quoteFailures,
}: {
  data: PeaSummaryResponse;
  summary: PeaSummary;
  payeeName: (payeeId: string) => string;
  quoteFailures: PeaQuoteFailure[];
}) {
  const { t, i18n } = useTranslation();
  const format = useFormat();

  const globalResult = peaGlobalResult(summary);
  const securitiesValue = peaSecuritiesValue(summary);
  const allocationRows = peaAllocationRows(summary);
  const realizedResults = peaRealizedResults(summary);
  const malformedReasons = peaMalformedReasonCounts(summary);
  const failureByPayeeId = new Map(
    quoteFailures.map(failure => [failure.payeeId, failure]),
  );
  const mappedPayeeIds = new Set(
    data.config.securities.map(security => security.payeeId),
  );
  const latestQuoteTimestamp = summary.positions.reduce<string | null>(
    (latest, position) =>
      position.quote && (latest == null || position.quote.timestamp > latest)
        ? position.quote.timestamp
        : latest,
    null,
  );
  const allQuotesFailed =
    quoteFailures.length > 0 &&
    summary.positions.length > 0 &&
    summary.positions.every(position => position.quote == null);

  const money = (cents: number | null, signed = false) =>
    cents == null
      ? t('Unavailable')
      : format(Math.round(cents), signed ? 'financial-with-sign' : 'financial');
  const percent = (fraction: number | null) =>
    fraction == null
      ? t('Unavailable')
      : new Intl.NumberFormat(i18n.language, {
          style: 'percent',
          maximumFractionDigits: 1,
        }).format(fraction);
  const decimal = (value: number, maximumFractionDigits = 4) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits }).format(
      value,
    );

  return (
    <View style={{ gap: 16 }}>
      {latestQuoteTimestamp && (
        <Block style={{ fontSize: 12, color: theme.pageTextSubdued }}>
          {t(
            'Quotes: Yahoo Finance via the quotes proxy, possibly delayed · {{time}}',
            {
              time: new Intl.DateTimeFormat(i18n.language, {
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(latestQuoteTimestamp)),
            },
          )}
        </Block>
      )}
      {quoteFailures.length > 0 && (
        <Block style={{ color: theme.warningText, fontSize: 12 }}>
          {allQuotesFailed
            ? t(
                'Quotes could not be fetched ({{tickers}}). The summary is shown without valuation.',
                {
                  tickers: quoteFailures
                    .map(failure => failure.ticker)
                    .join(', '),
                },
              )
            : t('Quotes could not be fetched for {{tickers}}.', {
                tickers: quoteFailures
                  .map(failure => failure.ticker)
                  .join(', '),
              })}
        </Block>
      )}
      {data.config.quotesUrl == null && data.config.securities.length > 0 && (
        <Block style={{ color: theme.pageTextSubdued, fontSize: 12 }}>
          <Trans>
            Set the quotes proxy URL in the settings to fetch quotes.
          </Trans>
        </Block>
      )}
      {data.config.quotesUrl != null && data.config.securities.length === 0 && (
        <Block style={{ color: theme.pageTextSubdued, fontSize: 12 }}>
          <Trans>Map payees to tickers in the settings to fetch quotes.</Trans>
        </Block>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        <HeadlineFigure
          label={t('Total invested')}
          value={money(summary.invested)}
        />
        <HeadlineFigure
          label={t('Current value')}
          value={
            summary.quotesComplete
              ? money(summary.totalValue)
              : t('Unavailable')
          }
        />
        <HeadlineFigure
          label={t('Realized gain/loss')}
          value={money(summary.realizedGain, true)}
          sign={peaSign(summary.realizedGain)}
        />
        <HeadlineFigure
          label={t('Unrealized gain/loss')}
          value={
            summary.quotesComplete
              ? money(summary.unrealizedGain, true)
              : t('Unavailable')
          }
          sign={
            summary.quotesComplete ? peaSign(summary.unrealizedGain) : undefined
          }
        />
      </View>

      <Section title={t('Overview')}>
        <Row
          label={t('Invested + global result = current value')}
          value={
            globalResult == null
              ? t('Unavailable without quotes')
              : `${money(summary.invested)} + ${money(globalResult, true)} = ${money(summary.totalValue)}`
          }
        />
        <Row label={t('Securities')} value={money(securitiesValue)} />
        <Row label={t('Cash')} value={money(summary.cash)} />
        <Row label={t('Dividends received')} value={money(summary.dividends)} />
        {summary.dayContribution != null && (
          <Row
            label={t('Day contribution')}
            value={money(summary.dayContribution, true)}
            sign={peaSign(summary.dayContribution)}
          />
        )}
      </Section>

      {summary.quotesComplete && allocationRows.length > 0 && (
        <Section title={t('Allocation')}>
          {allocationRows.map(row => (
            <View
              key={row.payeeId ?? 'cash'}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <Block style={{ width: 140, color: theme.pageText }}>
                {row.payeeId ? payeeName(row.payeeId) : t('Cash')}
              </Block>
              <View
                style={{
                  flex: 1,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: theme.menuBackground,
                }}
              >
                <View
                  style={{
                    height: '100%',
                    borderRadius: 4,
                    backgroundColor: theme.pillBorderDark,
                    width: `${Math.max(0, Math.min(100, row.fraction * 100))}%`,
                  }}
                />
              </View>
              <FinancialText style={{ width: 60, textAlign: 'right' }}>
                {percent(row.fraction)}
              </FinancialText>
            </View>
          ))}
        </Section>
      )}

      <Section title={t('Open positions')}>
        {summary.positions.length === 0 ? (
          <Block style={{ color: theme.pageTextSubdued }}>
            <Trans>No open position.</Trans>
          </Block>
        ) : (
          summary.positions.map(position => (
            <View
              key={position.payeeId}
              style={{
                gap: 2,
                paddingBottom: 8,
                borderBottom: `1px solid ${theme.tableBorder}`,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <Block style={{ fontWeight: 600, color: theme.pageText }}>
                  {payeeName(position.payeeId)}
                </Block>
                <FinancialText>{money(position.value)}</FinancialText>
              </View>
              <Block style={{ fontSize: 12, color: theme.pageTextSubdued }}>
                {t(
                  'Quantity {{quantity}} · Average cost {{averageCost}} · {{quote}}',
                  {
                    quantity: decimal(position.quantity),
                    averageCost: decimal(position.averageCost, 2),
                    quote: position.quote
                      ? t('Quote {{quote}} ({{source}})', {
                          quote: decimal(position.quote.price, 2),
                          source: position.quote.source,
                        })
                      : quoteUnavailableLabel(
                          failureByPayeeId.get(position.payeeId),
                          mappedPayeeIds.has(position.payeeId),
                          t,
                        ),
                  },
                )}
              </Block>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  fontSize: 12,
                }}
              >
                <Block style={{ color: theme.pageTextSubdued }}>
                  {t('Allocation {{allocation}}', {
                    allocation: percent(position.allocation),
                  })}
                </Block>
                <FinancialText
                  style={{
                    color:
                      position.unrealizedGain == null
                        ? theme.pageTextSubdued
                        : signColor(peaSign(position.unrealizedGain)),
                  }}
                >
                  {position.unrealizedGain == null
                    ? t('Unrealized gain/loss unavailable')
                    : money(position.unrealizedGain, true)}
                </FinancialText>
              </View>
              {position.dayContribution != null ? (
                <Block
                  style={{
                    fontSize: 12,
                    color: signColor(peaSign(position.dayContribution)),
                  }}
                >
                  {t('Day contribution {{amount}}', {
                    amount: money(position.dayContribution, true),
                  })}
                </Block>
              ) : (
                position.quote && (
                  <Block style={{ fontSize: 12, color: theme.pageTextSubdued }}>
                    <Trans>Day contribution unavailable</Trans>
                  </Block>
                )
              )}
            </View>
          ))
        )}
      </Section>

      <Section title={t('Realized results by security')}>
        {realizedResults.length === 0 ? (
          <Block style={{ color: theme.pageTextSubdued }}>
            <Trans>No realized result yet.</Trans>
          </Block>
        ) : (
          realizedResults.map(result => (
            <Row
              key={result.payeeId}
              label={
                result.quantity > 0
                  ? t('{{name}} (still held)', {
                      name: payeeName(result.payeeId),
                    })
                  : payeeName(result.payeeId)
              }
              value={money(result.realizedGain + result.dividends, true)}
              sign={peaSign(result.realizedGain + result.dividends)}
              detail={t('Sales {{sales}} · Dividends {{dividends}}', {
                sales: money(result.realizedGain, true),
                dividends: money(result.dividends),
              })}
            />
          ))
        )}
      </Section>

      {summary.malformed.length > 0 && (
        <Section title={t('Malformed transactions')}>
          <Block style={{ color: theme.warningText }}>
            {t(
              '{{count}} transaction(s) are excluded from the calculations until their tags are fixed:',
              { count: summary.malformed.length },
            )}
          </Block>
          {malformedReasons.map(reason => (
            <Block
              key={reason.code}
              style={{ fontSize: 12, color: theme.warningText }}
            >
              {t('{{label}} × {{count}}', {
                label: parseErrorLabel(reason.code, t),
                count: reason.count,
              })}
            </Block>
          ))}
        </Section>
      )}
    </View>
  );
}

function HeadlineFigure({
  label,
  value,
  sign,
}: {
  label: string;
  value: string;
  sign?: 'positive' | 'negative' | 'neutral';
}) {
  return (
    <View style={{ minWidth: 150, flex: 1, gap: 2 }}>
      <Block style={{ fontSize: 12, color: theme.pageTextSubdued }}>
        {label}
      </Block>
      <FinancialText
        style={{
          ...styles.largeText,
          fontWeight: 500,
          color: sign ? signColor(sign) : theme.pageText,
        }}
      >
        {value}
      </FinancialText>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Block
        style={{
          fontSize: 12,
          fontWeight: 600,
          color: theme.pageTextSubdued,
          textTransform: 'uppercase',
        }}
      >
        {title}
      </Block>
      {children}
    </View>
  );
}

function Row({
  label,
  value,
  detail,
  sign,
}: {
  label: string;
  value: string;
  detail?: string;
  sign?: 'positive' | 'negative' | 'neutral';
}) {
  return (
    <View
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}
    >
      <View>
        <Block style={{ color: theme.pageText }}>{label}</Block>
        {detail && (
          <Block style={{ fontSize: 12, color: theme.pageTextSubdued }}>
            {detail}
          </Block>
        )}
      </View>
      <FinancialText style={{ color: sign ? signColor(sign) : theme.pageText }}>
        {value}
      </FinancialText>
    </View>
  );
}

function signColor(sign: 'positive' | 'negative' | 'neutral') {
  switch (sign) {
    case 'positive':
      return theme.reportsNumberPositive;
    case 'negative':
      return theme.reportsNumberNegative;
    default:
      return theme.reportsNumberNeutral;
  }
}

function configErrorLabel(
  code: PeaConfigErrorCode,
  t: (key: string) => string,
): string {
  switch (code) {
    case 'invalid-json':
      return t('The securities mapping is not valid JSON.');
    case 'invalid-shape':
      return t('The securities mapping has an unexpected shape.');
    case 'unsupported-version':
      return t('The securities mapping version is not supported.');
    case 'missing-payee-id':
      return t('A security is missing its payee.');
    case 'missing-ticker':
      return t('A security is missing its ticker.');
    case 'invalid-ticker':
      return t('A security has an invalid ticker.');
    case 'invalid-isin':
      return t('A security has an invalid ISIN.');
    case 'duplicate-payee':
      return t('A payee is mapped to several securities.');
    case 'duplicate-ticker':
      return t('A ticker is mapped to several payees.');
    case 'invalid-quotes-url':
      return t('The quotes proxy URL is invalid.');
    default:
      return code;
  }
}

function parseErrorLabel(
  code: PeaParseErrorCode,
  t: (key: string) => string,
): string {
  switch (code) {
    case 'missing-operation':
      return t('Missing operation tag');
    case 'multiple-operations':
      return t('Several operation tags');
    case 'duplicate-tag':
      return t('Duplicated structured tag');
    case 'missing-quantity':
      return t('Missing #qte: tag');
    case 'missing-price':
      return t('Missing #cours: tag');
    case 'forbidden-tag':
      return t('Structured tag not allowed for this operation');
    case 'invalid-number':
      return t('Invalid number in a structured tag');
    case 'non-positive-quantity':
      return t('Quantity must be positive');
    case 'non-positive-price':
      return t('Price must be positive');
    case 'negative-fees':
      return t('Fees must not be negative');
    case 'sign-mismatch':
      return t('Amount sign does not match the operation');
    case 'amount-mismatch':
      return t('Amount does not match quantity × price ± fees');
    case 'missing-payee':
      return t('Missing payee');
    case 'oversell':
      return t('Sale larger than the quantity held');
    default:
      return code;
  }
}

function quoteUnavailableLabel(
  failure: PeaQuoteFailure | undefined,
  isMapped: boolean,
  t: TFunction,
): string {
  if (failure) {
    return t('Quote unavailable ({{ticker}}: {{reason}})', {
      ticker: failure.ticker,
      reason: quoteFailureReasonLabel(failure.reason, failure.detail, t),
    });
  }
  if (!isMapped) {
    return t('Quote unavailable (no ticker mapped)');
  }
  return t('Quote unavailable');
}

function quoteFailureReasonLabel(
  reason: PeaQuoteFailureReason,
  detail: string | null,
  t: TFunction,
): string {
  switch (reason) {
    case 'http-error':
      return t('HTTP {{status}}', { status: detail ?? '' });
    case 'network-error':
      return t('network error');
    case 'timeout':
      return t('timeout');
    case 'invalid-response':
      return t('invalid response');
    case 'yahoo-error':
      return detail
        ? t('Yahoo error {{code}}', { code: detail })
        : t('Yahoo error');
    case 'no-price':
      return t('no price in response');
    case 'unsupported-currency':
      return t('currency {{currency}} is not EUR', {
        currency: detail ?? '',
      });
    default:
      return reason;
  }
}
