import type { FormulaChartType } from './FormulaGraph';

export function FormulaLegend({
  plots,
}: {
  plots: Array<{
    key: string;
    name: string;
    color: string;
    chartType: FormulaChartType;
  }>;
}) {
  return (
    <ul
      style={{
        display: 'flex',
        justifyContent: 'center',
        flexWrap: 'wrap',
        gap: '6px 20px',
        listStyle: 'none',
        padding: 0,
        margin: '12px 8px 0',
      }}
    >
      {plots.map(plot => (
        <li
          key={plot.key}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflowWrap: 'anywhere',
          }}
        >
          <span
            aria-hidden
            style={{
              background: plot.color,
              width: plot.chartType === 'points' ? 10 : 12,
              borderRadius: plot.chartType === 'points' ? '50%' : 0,
              height: plot.chartType === 'line' ? 3 : 10,
              flexShrink: 0,
            }}
          />
          {plot.name}
        </li>
      ))}
    </ul>
  );
}
