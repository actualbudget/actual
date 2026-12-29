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

// Early reports included the percentage sign in the display name.
export function plotLabel(label?: string, unit?: string) {
  if (unit === undefined && label?.endsWith(' (%)')) {
    return { label: label.slice(0, -4), unit: '%' };
  }
  return { label, unit };
}
