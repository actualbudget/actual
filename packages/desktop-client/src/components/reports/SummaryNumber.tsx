import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { useFormat } from '#hooks/useFormat';
import { useResizeObserver } from '#hooks/useResizeObserver';

import { useMatchedFontSize } from './MatchedFontSize';
import { ReportCardValueSkeleton } from './ReportCardValueSkeleton';

const FONT_SIZE_SCALE_FACTOR = 1.6;
const CONTAINER_MARGIN = 8;

type ContainerSize = {
  width: number;
  height: number;
};

type SummaryNumberProps = {
  value: number;
  contentType: string;
  suffix?: string;
  loading?: boolean;
  // Render at the same font size as every other number that passes an id
  // (within a `MatchedFontSizeProvider`): the largest size that fits them all
  matchedFontSizeId?: string;
  // Render at this font size in pixels, shrinking only when the number would
  // not fit. Ignored when the size is matched.
  staticFontSize?: number;
};

export function SummaryNumber({
  value,
  contentType,
  suffix = '',
  loading = true,
  matchedFontSizeId,
  staticFontSize,
}: SummaryNumberProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const isNumericValue = Number.isFinite(value);

  let displayAmount =
    contentType === 'percentage'
      ? format(Math.abs(value), 'number')
      : format(Math.abs(Math.round(value)), 'financial');

  displayAmount += suffix;

  // The largest font size at which the number still fits its container
  const fitToContainerFontSize = `min(${(FONT_SIZE_SCALE_FACTOR * 100) / displayAmount.length}cqi, calc(100cqb - ${CONTAINER_MARGIN * 2}px))`;

  // A matched size has to be compared with other numbers, which CSS cannot
  // do, so that mode measures the container and works out the same fit in
  // pixels. The other modes leave the sizing to CSS.
  const [containerSize, setContainerSize] = useState<ContainerSize | null>(
    null,
  );
  const containerRef = useResizeObserver<HTMLDivElement>(
    ({ width, height }) =>
      setContainerSize(previousSize =>
        previousSize?.width === width && previousSize.height === height
          ? previousSize
          : { width, height },
      ),
    { measureOnAttach: true },
  );
  const fitFontSize =
    containerSize && !loading
      ? Math.max(
          1,
          Math.floor(
            Math.min(
              (FONT_SIZE_SCALE_FACTOR * containerSize.width) /
                displayAmount.length,
              containerSize.height - CONTAINER_MARGIN * 2,
            ),
          ),
        )
      : null;
  const { isMatched, matchedFontSize } = useMatchedFontSize({
    memberId: matchedFontSizeId,
    fitFontSize,
  });

  // A matched number stays hidden until the size it shares is known
  const isShowingSkeleton = loading || (isMatched && matchedFontSize === null);

  let fontSize = fitToContainerFontSize;
  if (isMatched) {
    fontSize = `${matchedFontSize ?? 0}px`;
  } else if (staticFontSize !== undefined) {
    fontSize = `min(${staticFontSize}px, ${fitToContainerFontSize})`;
  }

  const amountLabel = !isNumericValue
    ? t('Unknown amount')
    : value === 0
      ? t('Zero amount')
      : value < 0
        ? t('Negative amount: {{amount}}', { amount: displayAmount })
        : t('Positive amount: {{amount}}', { amount: displayAmount });

  return (
    // The container stays mounted while loading so that a matched number can
    // measure it before there is anything to show
    <View
      ref={isMatched ? containerRef : undefined}
      aria-label={isShowingSkeleton ? undefined : amountLabel}
      style={{
        alignItems: 'center',
        flexGrow: 1,
        flexShrink: 1,
        width: '100%',
        height: '100%',
        maxWidth: '100%',
        // The amount already scales to the available space. Further mobile
        // text inflation can push digits outside the card.
        textSizeAdjust: 'none',
        WebkitTextSizeAdjust: 'none',
        containerType: 'size',
        margin: `${CONTAINER_MARGIN}px 0`,
        justifyContent: 'center',
        color: !isNumericValue
          ? theme.reportsNumberNeutral
          : value === 0
            ? theme.reportsNumberNeutral
            : value < 0
              ? theme.reportsNumberNegative
              : theme.reportsNumberPositive,
      }}
    >
      {isShowingSkeleton ? (
        <ReportCardValueSkeleton />
      ) : (
        <FinancialText aria-hidden="true" style={{ fontSize, lineHeight: 1 }}>
          <PrivacyFilter>{displayAmount}</PrivacyFilter>
        </FinancialText>
      )}
    </View>
  );
}
