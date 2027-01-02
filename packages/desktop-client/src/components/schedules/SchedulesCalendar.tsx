import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { AnimatedLoading } from '@actual-app/components/icons/AnimatedLoading';
import {
  SvgCheveronLeft,
  SvgCheveronRight,
} from '@actual-app/components/icons/v1';
import { Popover } from '@actual-app/components/popover';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { TextOneLine } from '@actual-app/components/text-one-line';
import { theme } from '@actual-app/components/theme';
import { radius, spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import { getScheduledAmount } from '@actual-app/core/shared/schedules';
import type { ScheduleStatuses } from '@actual-app/core/shared/schedules';
import type { ScheduleEntity } from '@actual-app/core/types/models';

import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { useFormat } from '#hooks/useFormat';
import { useLocale } from '#hooks/useLocale';
import { usePayee } from '#hooks/usePayee';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { getStatusLabel } from '#util/schedule';

import {
  getCalendarWeeks,
  getScheduleCalendarEntries,
} from './scheduleCalendar';
import type { ScheduleCalendarEntry } from './scheduleCalendar';
import { getStatusProps } from './StatusBadge';
import { useFilteredSchedules } from './useFilteredSchedules';

const MAX_ENTRIES_PER_DAY = 2;

type SchedulesCalendarProps = {
  isLoading: boolean;
  schedules: readonly ScheduleEntity[];
  statuses: ScheduleStatuses;
  filter: string;
  onSelect: (id: ScheduleEntity['id']) => void;
};

export function SchedulesCalendar({
  isLoading,
  schedules,
  statuses,
  filter,
  onSelect,
}: SchedulesCalendarProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [firstDayOfWeekIdx] = useSyncedPref('firstDayOfWeekIdx');
  const [month, setMonth] = useState(monthUtils.currentMonth());

  const filteredSchedules = useFilteredSchedules({
    schedules,
    statuses,
    filter,
  });

  const weeks = getCalendarWeeks(month, firstDayOfWeekIdx);
  const entriesByDay = getScheduleCalendarEntries(
    filteredSchedules,
    statuses,
    weeks[0][0],
    weeks[weeks.length - 1][6],
  );

  return (
    <View style={{ flex: 1, minHeight: 0, gap: spacing.sm }}>
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
      >
        <Button
          variant="bare"
          aria-label={t('Previous month')}
          onPress={() => setMonth(monthUtils.prevMonth(month))}
        >
          <SvgCheveronLeft width={16} height={16} />
        </Button>
        <Button
          variant="bare"
          aria-label={t('Next month')}
          onPress={() => setMonth(monthUtils.nextMonth(month))}
        >
          <SvgCheveronRight width={16} height={16} />
        </Button>
        <Text
          aria-live="polite"
          style={{ ...styles.mediumText, fontWeight: 600 }}
        >
          {monthUtils.format(month, 'MMMM yyyy', locale)}
        </Text>
        {!monthUtils.isCurrentMonth(month) && (
          <Button
            variant="bare"
            onPress={() => setMonth(monthUtils.currentMonth())}
          >
            <Trans>Today</Trans>
          </Button>
        )}
      </View>
      <View
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          backgroundColor: theme.tableBackground,
          border: `1px solid ${theme.tableBorder}`,
          borderRadius: radius.sm,
        }}
      >
        <View
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            flexShrink: 0,
            color: theme.tableHeaderText,
            borderBottom: `1px solid ${theme.tableBorder}`,
          }}
        >
          {weeks[0].map(day => (
            <Text
              key={day}
              style={{ padding: spacing.xs, textAlign: 'center' }}
            >
              {monthUtils.format(day, 'EEE', locale)}
            </Text>
          ))}
        </View>
        {isLoading ? (
          <View
            style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
          >
            <AnimatedLoading width={25} color={theme.tableText} />
          </View>
        ) : (
          <View
            style={{
              flex: '1 0 auto',
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gridAutoRows: 'minmax(112px, 1fr)',
              gap: 1,
              backgroundColor: theme.tableBorder,
            }}
          >
            {weeks.flat().map(day => (
              <CalendarDay
                key={day}
                day={day}
                isOutsideMonth={monthUtils.monthFromDate(day) !== month}
                entries={entriesByDay.get(day) ?? []}
                onSelect={onSelect}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

type CalendarDayProps = {
  day: string;
  isOutsideMonth: boolean;
  entries: ScheduleCalendarEntry[];
  onSelect: SchedulesCalendarProps['onSelect'];
};

function CalendarDay({
  day,
  isOutsideMonth,
  entries,
  onSelect,
}: CalendarDayProps) {
  const locale = useLocale();
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const [isShowingAll, setIsShowingAll] = useState(false);

  const isToday = monthUtils.isCurrentDay(day);
  const dayLabel = monthUtils.format(day, 'PPPP', locale);
  const visibleEntries = entries.slice(0, MAX_ENTRIES_PER_DAY);
  const hiddenCount = entries.length - visibleEntries.length;

  return (
    <View
      role="group"
      aria-label={dayLabel}
      style={{
        padding: spacing.xs,
        gap: spacing.xxs,
        backgroundColor: isOutsideMonth
          ? theme.tableRowHeaderBackground
          : theme.tableBackground,
      }}
    >
      <Text
        style={{
          ...styles.smallText,
          alignSelf: 'flex-start',
          padding: '1px 5px',
          borderRadius: radius.pill,
          color: isOutsideMonth ? theme.tableTextLight : theme.tableText,
          ...(isToday && {
            color: theme.buttonPrimaryText,
            backgroundColor: theme.buttonPrimaryBackground,
          }),
        }}
      >
        {monthUtils.getDay(day)}
      </Text>
      {visibleEntries.map(entry => (
        <CalendarEntry
          key={entry.schedule.id}
          entry={entry}
          onSelect={onSelect}
        />
      ))}
      {hiddenCount > 0 && (
        <>
          <Button
            ref={moreButtonRef}
            variant="bare"
            style={{
              ...styles.smallText,
              justifyContent: 'flex-start',
              padding: '1px 5px',
            }}
            onPress={() => setIsShowingAll(true)}
          >
            <Trans count={hiddenCount}>+{{ count: hiddenCount }} more</Trans>
          </Button>
          <Popover
            triggerRef={moreButtonRef}
            isOpen={isShowingAll}
            onOpenChange={setIsShowingAll}
            placement="bottom start"
            aria-label={dayLabel}
            style={{ padding: spacing.sm, width: 260 }}
          >
            <View style={{ gap: spacing.xs }}>
              <Text style={{ fontWeight: 600 }}>{dayLabel}</Text>
              {entries.map(entry => (
                <CalendarEntry
                  key={entry.schedule.id}
                  entry={entry}
                  onSelect={id => {
                    setIsShowingAll(false);
                    onSelect(id);
                  }}
                />
              ))}
            </View>
          </Popover>
        </>
      )}
    </View>
  );
}

type CalendarEntryProps = {
  entry: ScheduleCalendarEntry;
  onSelect: SchedulesCalendarProps['onSelect'];
};

function CalendarEntry({
  entry: { schedule, status },
  onSelect,
}: CalendarEntryProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const { data: payee } = usePayee(schedule._payee);

  const { color, backgroundColor, Icon } = getStatusProps(status);
  const name = schedule.name || payee?.name || t('None');
  const amount = getScheduledAmount(schedule._amount);
  const amountText =
    getAmountPrefix(schedule._amountOp) +
    (amount > 0 ? '+' : '') +
    format(Math.abs(amount), 'financial');

  return (
    <Button
      variant="bare"
      aria-label={t('{{name}}, {{amount}}, {{status}}', {
        name,
        amount: amountText,
        status: getStatusLabel(status),
      })}
      style={{
        ...styles.smallText,
        color,
        backgroundColor,
        padding: '2px 5px',
        flexDirection: 'column',
        alignItems: 'stretch',
        minWidth: 0,
      }}
      onPress={() => onSelect(schedule.id)}
    >
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}
      >
        <Icon style={{ width: 10, height: 10, flexShrink: 0 }} />
        <TextOneLine style={{ flex: 1, textAlign: 'left' }} title={name}>
          {name}
        </TextOneLine>
      </View>
      {/* A clipped amount reads as a different amount, so one that doesn't fit
      wraps below the 1px spacer, out of sight. */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'flex-end',
          height: '1lh',
          overflow: 'hidden',
        }}
      >
        <View style={{ width: 1, height: '1lh' }} />
        <FinancialText style={{ whiteSpace: 'nowrap' }}>
          <PrivacyFilter>{amountText}</PrivacyFilter>
        </FinancialText>
      </View>
    </Button>
  );
}

function getAmountPrefix(op: ScheduleEntity['_amountOp']) {
  if (op === 'isapprox') {
    return '~';
  }
  return op === 'isbetween' ? '±' : '';
}
