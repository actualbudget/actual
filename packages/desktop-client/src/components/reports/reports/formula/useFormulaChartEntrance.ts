import { useEffect, useMemo, useState } from 'react';

import { useRechartsAnimation } from '#components/reports/chart-theme';

import type { ChartView } from './FormulaChartPicker';
import type { ReportDataset } from './formulaPreview';

const duration = 450;

// Keep the entrance in the report so switching chart components doesn't
// restart it. Each widget animates once.
export function useFormulaChartEntrance(
  widgetId: string,
  view: ChartView,
  data?: ReportDataset[],
) {
  const [element, observe] = useState<HTMLDivElement | null>(null);
  const [entrance, setEntrance] = useState<{
    widgetId: string;
    view?: ChartView;
    data?: ReportDataset[];
    playing: boolean;
  }>();
  const waiting = entrance?.widgetId !== widgetId;
  const playing =
    !waiting &&
    entrance.playing &&
    entrance.view === view &&
    entrance.data === data;
  const settings = useRechartsAnimation({
    isAnimationActive: playing,
    animationDuration: duration,
  });

  useEffect(() => {
    if (!waiting || !element || !data) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setEntrance({ widgetId, view, data, playing: true });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [waiting, element, widgetId, view, data]);

  useEffect(() => {
    if (!entrance?.playing) return;
    const finish = () =>
      setEntrance({ widgetId: entrance.widgetId, playing: false });
    if (!playing || !settings.isAnimationActive) {
      finish();
      return;
    }
    const timer = setTimeout(finish, duration + 100);
    return () => clearTimeout(timer);
  }, [entrance, playing, settings.isAnimationActive]);

  const animation = useMemo(
    () => ({ ...settings, animationBegin: 0 }),
    [settings],
  );
  return { observe, ready: !waiting, animation };
}

export type FormulaChartEntrance = ReturnType<typeof useFormulaChartEntrance>;
