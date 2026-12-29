import { Trans } from 'react-i18next';

import type { FormulaReportWidget } from '@actual-app/core/types/models';

import { FormulaGraph } from './FormulaGraph';
import { FormulaScatterGraph } from './FormulaScatterGraph';
import { FormulaShareGraph } from './FormulaShareGraph';
import { useFormulaChartEntrance } from './useFormulaChartEntrance';
import type { useFormulaReport } from './useFormulaReport';

export function FormulaReportChart({
  result,
  widgetId,
  config,
  compact = false,
}: {
  result: ReturnType<typeof useFormulaReport>;
  widgetId: string;
  config: FormulaReportWidget['meta'];
  compact?: boolean;
}) {
  const {
    view,
    share,
    series,
    plots,
    number,
    parents,
    canStack,
    preview,
    report,
  } = result;
  const { axes = {}, guide = false, stack = false } = config;
  const entrance = useFormulaChartEntrance(widgetId, view, report.data);
  if (
    compact &&
    view === 'combined' &&
    !plots.some(
      plot =>
        plot.visible &&
        plot.dataset?.rows.some(row => row.result.value !== null),
    )
  ) {
    return (
      <Trans>
        No values to plot. Open the report to check the calculations.
      </Trans>
    );
  }
  return (
    <>
      {view === 'scatter' && series.length > 1 && (
        <FormulaScatterGraph
          compact={compact}
          entrance={entrance}
          x={plots.find(plot => plot.id === axes.x)}
          y={plots.find(plot => plot.id === axes.y)}
          guide={guide}
          number={number}
        />
      )}
      {share && preview && (
        <FormulaShareGraph
          compact={compact}
          entrance={entrance}
          dataset={preview}
          unit={plots[result.selected]?.unit}
          parents={parents}
          type={share}
          number={number}
        />
      )}
      <FormulaGraph
        compact={compact}
        entrance={entrance}
        plots={view === 'combined' ? plots : []}
        stack={stack && canStack}
        number={number}
      />
    </>
  );
}
