import React, { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { SvgExclamationSolid } from '@actual-app/components/icons/v1';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { Tooltip } from '@actual-app/components/tooltip';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type { CustomReportEntity } from '@actual-app/core/types/models';

import { DateRange } from '#components/reports/DateRange';
import { getLiveRange } from '#components/reports/getLiveRange';
import { ReportCard } from '#components/reports/ReportCard';
import { ReportCardName } from '#components/reports/ReportCardName';
import { ReportOptions } from '#components/reports/ReportOptions';
import { calculateHasWarning } from '#components/reports/util';
import { useAccountGroups } from '#hooks/useAccountGroups';
import { useAccounts } from '#hooks/useAccounts';
import { useCategories } from '#hooks/useCategories';
import { usePayees } from '#hooks/usePayees';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { useTags } from '#hooks/useTags';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';
import { useUpdateReportMutation } from '#reports/mutations';

import { GetCardData } from './GetCardData';
import { MissingReportCard } from './MissingReportCard';

type CustomReportListCardsProps = {
  widgetId: string;
  isEditing?: boolean;
  report?: CustomReportEntity;
};

export function CustomReportListCards({
  widgetId,
  isEditing,
  report,
}: CustomReportListCardsProps) {
  // It's possible for a dashboard to reference a non-existing
  // custom report
  if (!report) {
    return (
      <MissingReportCard widgetId={widgetId} isEditing={isEditing}>
        <Trans>This custom report has been deleted.</Trans>
      </MissingReportCard>
    );
  }

  return (
    <CustomReportListCardsInner
      widgetId={widgetId}
      isEditing={isEditing}
      report={report}
    />
  );
}

function CustomReportListCardsInner({
  widgetId,
  isEditing,
  report,
}: CustomReportListCardsProps & {
  report: CustomReportEntity;
}) {
  const { t } = useTranslation();

  const dispatch = useDispatch();

  const [nameMenuOpen, setNameMenuOpen] = useState(false);
  const [earliestTransaction, setEarliestTransaction] = useState('');
  const [latestTransaction, setLatestTransaction] = useState('');

  const { data: payees = [] } = usePayees();
  const { data: accounts = [] } = useAccounts();
  const { data: accountGroups = [] } = useAccountGroups();
  const { data: categories = { list: [], grouped: [] } } = useCategories();
  const { data: tags = [] } = useTags();

  const hasWarning = calculateHasWarning(report.conditions ?? [], {
    categories: categories.list,
    payees,
    accounts,
    tags,
    tagScope: report.groupBy === 'Tag' ? report.tagScope : undefined,
    accountGroups,
  });

  const [_firstDayOfWeekIdx] = useSyncedPref('firstDayOfWeekIdx');
  const firstDayOfWeekIdx = _firstDayOfWeekIdx || '0';

  useEffect(() => {
    async function run() {
      const earliestTrans = await send('get-earliest-transaction');
      const latestTrans = await send('get-latest-transaction');
      setEarliestTransaction(
        earliestTrans ? earliestTrans.date : monthUtils.currentDay(),
      );
      setLatestTransaction(
        latestTrans ? latestTrans.date : monthUtils.currentDay(),
      );
    }
    void run();
  }, []);

  const isWeekRange =
    !report.isDateStatic &&
    ReportOptions.dateRangeType.get(report.dateRange) === 'Week';

  let startDate = report.startDate;
  let endDate = report.endDate;
  if (!report.isDateStatic) {
    const [liveStart, liveEnd] = getLiveRange(
      report.dateRange,
      earliestTransaction,
      latestTransaction,
      report.includeCurrentInterval,
      firstDayOfWeekIdx,
      { start: report.startDate, end: report.endDate },
    );
    startDate = liveStart || report.startDate;
    endDate = liveEnd || report.endDate;
  }

  const updateReportMutation = useUpdateReportMutation();

  const onSaveName = async (name: string) => {
    const updatedReport = {
      ...report,
      name,
    };

    updateReportMutation.mutate(
      { report: updatedReport },
      {
        onSuccess: () => {
          setNameMenuOpen(false);
        },
        onError: error => {
          dispatch(
            addNotification({
              notification: {
                type: 'error',
                message: t('Failed saving report name: {{error}}', {
                  error: error.message,
                }),
              },
            }),
          );
          setNameMenuOpen(true);
        },
      },
    );
  };

  return (
    <ReportCard
      widgetId={widgetId}
      isEditing={isEditing}
      disableClick={nameMenuOpen}
      to={`/reports/custom/${report.id}`}
      onRename={() => setNameMenuOpen(true)}
    >
      <View style={{ flex: 1, padding: 10 }}>
        <View
          style={{
            flexShrink: 0,
            // Together with the outer padding, this matches the 20px header
            // padding used by the native dashboard cards
            padding: 10,
            paddingBottom: 5,
          }}
        >
          <View style={{ flex: 1 }}>
            <ReportCardName
              name={report.name}
              isEditing={nameMenuOpen}
              onChange={onSaveName}
              onClose={() => setNameMenuOpen(false)}
            />
            {isWeekRange ? (
              // DateRange only shows months, so a week that spans two months
              // would read like a two-month range. Keep the range's name.
              <Text style={{ color: theme.pageTextSubdued }}>
                {t(report.dateRange)}
              </Text>
            ) : (
              <DateRange start={startDate} end={endDate} />
            )}
          </View>
        </View>
        <GetCardData
          report={report}
          payees={payees}
          accounts={accounts}
          categories={categories}
          tags={tags}
          earliestTransaction={earliestTransaction}
          latestTransaction={latestTransaction}
          firstDayOfWeekIdx={firstDayOfWeekIdx}
          showTooltip={!isEditing}
        />
      </View>
      {hasWarning && (
        <View style={{ padding: 5, position: 'absolute', bottom: 0 }}>
          <Tooltip
            content={t(
              'The widget is configured to use a non-existing filter or tag value. Edit this report to remove the warning.',
            )}
            placement="bottom start"
            style={{ ...styles.tooltip, maxWidth: 300 }}
          >
            <SvgExclamationSolid
              width={20}
              height={20}
              style={{ color: theme.warningText }}
            />
          </Tooltip>
        </View>
      )}
    </ReportCard>
  );
}
