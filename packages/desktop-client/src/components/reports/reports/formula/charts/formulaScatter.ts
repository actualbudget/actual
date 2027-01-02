import type { ReportDataset } from '#components/reports/reports/formula/calculations/formulaPreview';

export function scatterPoints(x: ReportDataset, y: ReportDataset) {
  const values = new Map(y.rows.map(row => [row.group.key, row.result.value]));
  return x.rows.flatMap(({ group, result }) => {
    const vertical = values.get(group.key);
    if (result.value === null || vertical == null) return [];
    return [{ label: group.label, x: result.value, y: vertical }];
  });
}

export type ScatterAxes<T = number> = { x?: T; y?: T };
export function hasValidAxes(
  axes: ScatterAxes<string>,
  series: Array<{ id: string }>,
) {
  return (
    axes.x !== axes.y &&
    series.some(item => item.id === axes.x) &&
    series.some(item => item.id === axes.y)
  );
}

export function assignAxis<T extends string | number>(
  axes: ScatterAxes<T>,
  axis: 'x' | 'y',
  id: T,
) {
  const other = axis === 'x' ? 'y' : 'x';
  return {
    ...axes,
    [axis]: id,
    [other]: axes[other] === id ? axes[axis] : axes[other],
  };
}
