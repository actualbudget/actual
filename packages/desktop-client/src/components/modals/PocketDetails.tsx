import { Trans, useTranslation } from 'react-i18next';

import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type { PocketMonth } from '@actual-app/core/server/budget/pocket-readers';
import type {
  PocketIncompleteReason,
  PocketValuation,
} from '@actual-app/core/server/budget/reservations';

import { NativeAmount } from '#components/budget/NativeAmount';
import { Amount } from '#components/budget/pocketDisplay';
import { PocketDetailRow } from '#components/modals/PocketDetailRow';
import { useCategories } from '#hooks/useCategories';
import type { PocketBacking } from '#hooks/useCategoryPockets';
import { useSyncedPref } from '#hooks/useSyncedPref';

export function PocketDetails({
  pocket,
  backing,
}: {
  pocket: PocketMonth;
  backing?: PocketBacking;
}) {
  const { t } = useTranslation();
  const { data: categories } = useCategories();
  const [baseCurrency] = useSyncedPref('defaultCurrencyCode');
  const reasons = useReasonLabels();
  const valuations = {
    market: t('Market rate'),
    unreserved: t('Nothing reserved'),
    'included-rate': t('Valued at included rate'),
    'last-unit-value': t('Valued at last unit value'),
    unvalued: t('Unvalued'),
    'unknown-native': t('Unknown amount'),
  } satisfies Record<PocketValuation, string>;
  const statuses = {
    live: null,
    retired: null,
    duplicate: t('Duplicate'),
    orphan: t('Orphan'),
    unresolved: t('Unresolved owner'),
  };
  const { currency, precision } = pocket;
  const native = (value: number | null) => (
    <NativeAmount value={value} currency={currency} precision={precision} />
  );
  const name = (id: string) =>
    categories?.list.find(c => c.id === id)?.name ?? t('Deleted category');

  return (
    <View style={{ padding: `0 ${spacing.lg}px`, gap: spacing.md }}>
      <section
        aria-label={t('{{currency}} slot', { currency })}
        style={sectionStyle}
      >
        <dl style={listStyle}>
          <PocketDetailRow label={t('Budgeted')}>
            {native(pocket.budgeted)}
          </PocketDetailRow>
          <PocketDetailRow label={t('Spent')}>
            {native(pocket.spent)}
          </PocketDetailRow>
          <PocketDetailRow label={t('Balance')}>
            {native(pocket.balance)}
          </PocketDetailRow>
          <PocketDetailRow label={t('Value')}>
            <Amount value={pocket.balanceBase} />
          </PocketDetailRow>
          <PocketDetailRow label={t('Assigned in the budget currency')}>
            <Amount value={pocket.budgetedBase} />
          </PocketDetailRow>
          <PocketDetailRow label={t('FX contribution')}>
            <Amount value={pocket.fxContribution} />
          </PocketDetailRow>
        </dl>
        <Text>{valuations[pocket.valuation]}</Text>
        {pocket.rate && (
          <Text>
            {t('Rate on {{date}}: 1 {{currency}} = {{rate}} {{base}}', {
              date: pocket.valuationDate,
              currency,
              // Stored as units per budget unit; shown foreign first.
              rate: Number((1 / Number(pocket.rate.rate)).toPrecision(15)),
              base: baseCurrency,
            })}
          </Text>
        )}
        {pocket.incomplete.map(reason => (
          <Text key={reason}>{reasons[reason]}</Text>
        ))}
      </section>

      {backing && (
        <section
          aria-label={t('{{currency}} backing', { currency })}
          style={sectionStyle}
        >
          <dl style={listStyle}>
            {/* Backing is currency wide, at the explanation's own scale. */}
            <PocketDetailRow label={t('Reserved')}>
              <NativeAmount
                value={backing.reserved}
                currency={currency}
                precision={backing.precision}
              />
            </PocketDetailRow>
            <PocketDetailRow label={t('Held')}>
              <NativeAmount
                value={backing.held}
                currency={currency}
                precision={backing.precision}
              />
            </PocketDetailRow>
          </dl>
          {backing.shortage && (
            <Text style={{ color: theme.warningText }}>
              <Trans>Reserved, not held</Trans>
            </Text>
          )}
        </section>
      )}

      <details>
        <summary>
          <Trans count={pocket.lanes.length}>
            Lanes ({{ count: pocket.lanes.length }})
          </Trans>
        </summary>
        <ul aria-label={t('Budget lanes')} style={lanesStyle}>
          {pocket.lanes.map(lane => (
            <li key={lane.laneId} style={sectionStyle}>
              <Text style={{ fontWeight: 600 }}>
                {name(lane.originCategoryId)}
              </Text>
              <Text>
                {lane.kind === 'own' ? t('Own lane') : t('Inherited')}
              </Text>
              {statuses[lane.status] && <Text>{statuses[lane.status]}</Text>}
              <dl style={listStyle}>
                <PocketDetailRow label={t('Budgeted')}>
                  {native(lane.budgeted)}
                </PocketDetailRow>
                <PocketDetailRow label={t('Spent')}>
                  {native(lane.spent)}
                </PocketDetailRow>
                <PocketDetailRow label={t('Balance')}>
                  {native(lane.balance)}
                </PocketDetailRow>
                <PocketDetailRow label={t('Value')}>
                  {lane.valueKind === 'unknown' ? (
                    <Trans>Value unavailable</Trans>
                  ) : (
                    <Amount value={lane.balanceBase} />
                  )}
                </PocketDetailRow>
              </dl>
              {lane.budgetedBase === null && lane.captureDate && (
                <Text>
                  {t('Pending since {{date}}', { date: lane.captureDate })}
                </Text>
              )}
              {lane.carryover && (
                <Text>
                  <Trans>Rollover overspending</Trans>
                </Text>
              )}
            </li>
          ))}
        </ul>
      </details>
    </View>
  );
}

function useReasonLabels() {
  const { t } = useTranslation();
  return {
    'rate-unavailable': t('No exchange rate is available for this date.'),
    'fx-excluded': t('Some FX changes were left out of To Budget.'),
    'reservation-unvalued': t('This reservation could not be valued.'),
    'reservation-incomplete': t(
      'Part of this reservation is not yet included in To Budget.',
    ),
    'entry-pending': t(
      'Some assignments have no frozen budget-currency amount yet.',
    ),
    'precision-unavailable': t('Recorded currency precision is unavailable.'),
    'pair-encoding-mismatch': t(
      'An assignment is recorded in another currency.',
    ),
    'amount-out-of-range': t('An amount exceeds supported bounds.'),
    'owner-unresolved': t('A lane in this slot has no resolved owner.'),
  } satisfies Record<PocketIncompleteReason, string>;
}

const sectionStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  borderTop: `1px solid ${theme.tableBorder}`,
  paddingTop: spacing.sm,
} as const;

const listStyle = {
  margin: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
} as const;

const lanesStyle = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: spacing.sm,
} as const;
