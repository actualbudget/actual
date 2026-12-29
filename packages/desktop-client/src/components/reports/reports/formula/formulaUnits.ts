export function formatValue(
  number: Intl.NumberFormat,
  value: number,
  unit?: string,
) {
  const formatted = number.format(value);
  return unit ? formatted + (unit === '%' ? '' : ' ') + unit : formatted;
}

export function sharedUnit(plots: Array<{ unit?: string }>) {
  const unit = plots[0]?.unit;
  return plots.every(plot => plot.unit === unit) ? unit : undefined;
}
