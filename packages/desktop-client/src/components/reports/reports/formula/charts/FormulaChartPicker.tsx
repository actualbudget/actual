import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';

import type { ShareType } from './FormulaShareGraph';

export type ChartView = 'combined' | 'scatter' | ShareType;

const icons = {
  combined: (
    <>
      <path d="M3 3v18h18M7 17v-4m6 4v-7m6 7v-5" />
      <path d="m6 9 6-5 5 3 4-4" />
    </>
  ),
  scatter: (
    <>
      <path d="M3 3v18h18" />
      <g fill="currentColor" stroke="none">
        {[
          [7, 15],
          [10, 10],
          [13, 13],
          [15, 6],
          [19, 9],
          [20, 3],
        ].map(([cx, cy]) => (
          <circle key={cx} cx={cx} cy={cy} r="1.7" />
        ))}
      </g>
    </>
  ),
  pie: <path d="M10 3a9 9 0 1 0 11 11H10ZM14 2v8h8a9 9 0 0 0-8-8Z" />,
  donut: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v5m4 4h5" />
    </>
  ),
  treemap: (
    <>
      <rect x="2" y="3" width="20" height="18" rx="2" />
      <path d="M11 3v18m0-10h11m-6 0v10" />
    </>
  ),
};

export function FormulaChartPicker({
  value,
  hasPair,
  categorical,
  onChange,
}: {
  value: ChartView;
  hasPair: boolean;
  categorical: boolean;
  onChange: (view: ChartView) => void;
}) {
  const { t } = useTranslation();
  const options: [ChartView, string][] = [
    ['combined', t('Combined')],
    ['scatter', t('Scatter')],
  ];
  if (categorical) {
    options.push(
      ['pie', t('Pie')],
      ['donut', t('Donut')],
      ['treemap', t('Treemap')],
    );
  }
  return (
    <fieldset
      aria-label={t('Chart type')}
      style={{
        border: 0,
        padding: 0,
        margin: 0,
        minWidth: 0,
        display: 'flex',
        gap: 4,
        flexWrap: 'wrap',
      }}
    >
      {options.map(([type, label]) => (
        <Button
          key={type}
          variant={value === type ? 'primary' : 'normal'}
          aria-pressed={value === type}
          isDisabled={type === 'scatter' && !hasPair}
          onPress={() => onChange(type)}
          style={{ gap: 6 }}
        >
          <svg
            aria-hidden
            width={18}
            height={18}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            {icons[type]}
          </svg>
          {label}
        </Button>
      ))}
    </fieldset>
  );
}
