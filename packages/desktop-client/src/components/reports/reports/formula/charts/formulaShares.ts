import type { ReportDataset } from '#components/reports/reports/formula/calculations/formulaPreview';

export function formulaShares(
  rows: ReportDataset['rows'],
  parents: Map<string, { id: string; name: string }>,
) {
  if (rows.some(row => row.result.error)) return 'error';
  if (rows.some(row => (row.result.value ?? 0) < 0)) return 'negative';
  // Allocate slots in budget order before sorting by amount. Empty groups
  // should not consume colors that could distinguish visible groups.
  const indexes = new Map<string | null, number>();
  const items = rows
    .flatMap(({ group, result }) => {
      if (!result.value) return [];
      const parent = group.key ? parents.get(group.key) : undefined;
      const key = parent?.id ?? group.key;
      let groupIndex = indexes.get(key);
      if (groupIndex === undefined) {
        groupIndex = indexes.size;
        indexes.set(key, groupIndex);
      }
      return [
        {
          groupIndex,
          name: group.label,
          parent,
          value: result.value,
        },
      ];
    })
    .sort((a, b) => b.value - a.value);
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (!total) return 'empty';
  return { items, total };
}
