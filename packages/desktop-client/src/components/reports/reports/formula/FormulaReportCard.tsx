import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { View } from '@actual-app/components/view';
import type { FormulaReportWidget } from '@actual-app/core/types/models';

import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { ReportCard } from '#components/reports/ReportCard';
import { ReportCardName } from '#components/reports/ReportCardName';

import { FormulaReportChart } from './FormulaReportChart';
import { useFormulaReport } from './useFormulaReport';

type Props = {
  widget: FormulaReportWidget;
  isEditing: boolean;
  onMetaChange: (meta: FormulaReportWidget['meta']) => void;
};
export function FormulaReportCard({ widget, isEditing, onMetaChange }: Props) {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState(false);
  return (
    <ReportCard
      widgetId={widget.id}
      isEditing={isEditing}
      disableClick={renaming}
      to={`/reports/formula-report/${widget.id}`}
      onRename={() => setRenaming(true)}
    >
      <View style={{ flex: 1, padding: 16, overflow: 'auto' }}>
        <ReportCardName
          name={widget.meta.name || t('Formula report')}
          isEditing={renaming}
          onChange={name => {
            onMetaChange({ ...widget.meta, name });
            setRenaming(false);
          }}
          onClose={() => setRenaming(false)}
        />
        <CardChart widget={widget} />
      </View>
    </ReportCard>
  );
}

function CardChart({ widget }: { widget: FormulaReportWidget }) {
  const result = useFormulaReport(widget.meta);
  if (result.issue || result.message) {
    return <div role="alert">{result.issue?.message ?? result.message}</div>;
  }
  if (result.report.isPending) return <LoadingIndicator />;
  return (
    <FormulaReportChart
      result={result}
      config={widget.meta}
      widgetId={widget.id}
      compact
    />
  );
}
