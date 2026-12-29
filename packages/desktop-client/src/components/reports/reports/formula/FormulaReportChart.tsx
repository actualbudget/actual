import { Trans } from 'react-i18next';

import type { FormulaReportWidget } from '@actual-app/core/types/models';

import { FormulaGraph } from './FormulaGraph';
import { FormulaScatterGraph } from './FormulaScatterGraph';
import { FormulaShareGraph } from './FormulaShareGraph';
import type { useFormulaReport } from './useFormulaReport';

export function FormulaReportChart({
  result,
  config,
  compact = false,
}: {
  result: ReturnType<typeof useFormulaReport>;
  config: FormulaReportWidget['meta'];
  compact?: boolean;
}) {
  const { view, share, series, plots, number, parents, canStack, preview } =
    result;
  const { axes = {}, guide = false, stack = false } = config;
  const { showLegend = true, showGrid = true } = config;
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
          showPercentages={config.showPercentages ?? true}
          showCategoryLabels={config.showCategoryLabels ?? true}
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
