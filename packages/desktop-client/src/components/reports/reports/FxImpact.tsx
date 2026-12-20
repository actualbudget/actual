import { useParams } from 'react-router';

import type { FxImpactWidget } from '@actual-app/core/types/models';

import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { FxImpactInternal } from '#components/reports/reports/FxImpactInternal';
import { useDashboardWidget } from '#hooks/useDashboardWidget';

export function FxImpact() {
  const params = useParams();
  const { data: widget, isPending } = useDashboardWidget<FxImpactWidget>({
    id: params.id,
    type: 'fx-impact-card',
  });

  if (params.id && isPending) {
    return <LoadingIndicator />;
  }

  // Selections start from the widget's saved meta, so another widget remounts.
  return <FxImpactInternal key={widget?.id} widget={widget} />;
}
