import { Trans } from 'react-i18next';

import type { useFormulaReport } from '#components/reports/reports/formula/useFormulaReport';

import { FormulaGraph } from './FormulaGraph';
import { FormulaScatterGraph } from './FormulaScatterGraph';
import { FormulaShareGraph } from './FormulaShareGraph';

export function FormulaReportChart({
  result,
  compact = false,
}: {
  result: ReturnType<typeof useFormulaReport>;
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
    axes,
    settings,
  } = result;
  const { guide, stack, showLegend, showGrid } = settings;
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
          x={plots.find(plot => plot.id === axes.x)}
          y={plots.find(plot => plot.id === axes.y)}
          guide={guide}
          showGrid={showGrid}
          showLegend={showLegend}
          number={number}
        />
      )}
      {share && preview && (
        <FormulaShareGraph
          compact={compact}
          dataset={preview}
          unit={plots[result.selected]?.unit}
          parents={parents}
          type={share}
          showPercentages={settings.showPercentages}
          showCategoryLabels={settings.showCategoryLabels}
          number={number}
        />
      )}
      <FormulaGraph
        compact={compact}
        plots={view === 'combined' ? plots : []}
        showGrid={showGrid}
        showLegend={showLegend}
        stack={stack && canStack}
        number={number}
      />
    </>
  );
}
