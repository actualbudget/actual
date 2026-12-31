import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Menu } from '@actual-app/components/menu';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  SummaryContent,
  SummaryWidget,
} from '@actual-app/core/types/models';

import { DEFAULT_STATIC_FONT_SIZE } from '#components/reports/constants';
import { DateRange } from '#components/reports/DateRange';
import { ReportCard } from '#components/reports/ReportCard';
import { ReportCardName } from '#components/reports/ReportCardName';
import { calculateTimeRange } from '#components/reports/reportRanges';
import { summarySpreadsheet } from '#components/reports/spreadsheets/summary-spreadsheet';
import { getSummaryFontSizeModeOptions } from '#components/reports/summaryFontSizeModes';
import { SummaryNumber } from '#components/reports/SummaryNumber';
import { useReport } from '#components/reports/useReport';
import { useContextMenu } from '#hooks/useContextMenu';
import { useLocale } from '#hooks/useLocale';

type SummaryCardProps = {
  widgetId: string;
  isEditing?: boolean;
  meta?: SummaryWidget['meta'];
  onMetaChange: (newMeta: SummaryWidget['meta']) => void;
};

export function SummaryCard({
  widgetId,
  isEditing,
  meta = {},
  onMetaChange,
}: SummaryCardProps) {
  const locale = useLocale();
  const { t } = useTranslation();
  const [latestTransaction, setLatestTransaction] = useState<string>('');
  const [nameMenuOpen, setNameMenuOpen] = useState(false);

  useEffect(() => {
    async function fetchLatestTransaction() {
      const latestTrans = await send('get-latest-transaction');
      setLatestTransaction(
        latestTrans ? latestTrans.date : monthUtils.currentDay(),
      );
    }
    void fetchLatestTransaction();
  }, []);

  const [start, end] = calculateTimeRange(
    meta?.timeFrame,
    {
      start: monthUtils.dayFromDate(monthUtils.currentMonth()),
      end: monthUtils.currentDay(),
      mode: 'full',
    },
    latestTransaction,
  );

  const content = useMemo(
    () =>
      (meta?.content
        ? (() => {
            try {
              return JSON.parse(meta.content);
            } catch (error) {
              console.error('Failed to parse meta.content:', error);
              return { type: 'sum' };
            }
          })()
        : { type: 'sum' }) as SummaryContent,
    [meta],
  );

  const params = useMemo(
    () =>
      summarySpreadsheet(
        start,
        end,
        meta?.conditions,
        meta?.conditionsOp,
        content,
        locale,
      ),
    [start, end, meta?.conditions, meta?.conditionsOp, content, locale],
  );

  const data = useReport('summary', params);

  const fontSizeMode = meta?.fontSizeMode ?? 'dynamic';
  const isFontSizeMatched = fontSizeMode === 'matched';
  const staticFontSize =
    meta?.staticFontSize && meta.staticFontSize > 0
      ? meta.staticFontSize
      : DEFAULT_STATIC_FONT_SIZE;

  const contextMenuTriggerRef = useRef<HTMLDivElement>(null);

  useContextMenu({
    triggerRef: contextMenuTriggerRef,
    items: [
      {
        type: Menu.label,
        name: t('Number size:'),
        text: '',
      },
      ...getSummaryFontSizeModeOptions(t).map(([mode, label]) => ({
        name: `font-size-${mode}`,
        text: label,
        onClick: () => onMetaChange({ ...meta, fontSizeMode: mode }),
      })),
      Menu.line,
    ],
  });

  return (
    <ReportCard
      widgetId={widgetId}
      isEditing={isEditing}
      disableClick={nameMenuOpen}
      to={`/reports/summary/${widgetId}`}
      onRename={() => setNameMenuOpen(true)}
      contextMenuTriggerRef={contextMenuTriggerRef}
      // A matched card takes part in the shared size even while it is
      // scrolled out of view, or the cards on screen would shrink the moment
      // it scrolled into view
      shouldRenderOffscreen={isFontSizeMatched}
    >
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <View style={{ flexGrow: 0, flexShrink: 0, padding: 20 }}>
          <ReportCardName
            name={meta?.name || t('Summary')}
            isEditing={nameMenuOpen}
            onChange={newName => {
              onMetaChange({
                ...meta,
                content: JSON.stringify(content),
                name: newName,
              });
              setNameMenuOpen(false);
            }}
            onClose={() => setNameMenuOpen(false)}
          />
          <DateRange start={start} end={end} />
        </View>
        <View
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            flexGrow: 1,
            flexShrink: 1,
          }}
        >
          <SummaryNumber
            value={data?.total ?? 0}
            contentType={content.type}
            suffix={content.type === 'percentage' ? '%' : ''}
            loading={!data}
            matchedFontSizeId={isFontSizeMatched ? widgetId : undefined}
            staticFontSize={
              fontSizeMode === 'static' ? staticFontSize : undefined
            }
          />
        </View>
      </View>
    </ReportCard>
  );
}
