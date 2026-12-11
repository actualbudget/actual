import { useTranslation } from 'react-i18next';

import type { FxImpactAccountReason } from '@actual-app/core/types/models';

import { Note } from '#components/reports/reports/fx-impact/Note';

import type { ResultAccount } from './types';
import { useFormatDate } from './useFormatDate';
import { useReasonLabels } from './useReasonLabels';

export function Reasons({
  reasons,
  accounts,
}: {
  reasons: FxImpactAccountReason[];
  accounts: Map<string, ResultAccount>;
}) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const labels = useReasonLabels();
  return reasons.map(reason => (
    <Note key={`${reason.reason}-${reason.since}-${reason.fromAccountId}`}>
      {reason.fromAccountId
        ? t('{{reason}} since {{date}}, from {{account}}', {
            reason: labels[reason.reason],
            date: formatDate(reason.since),
            account:
              accounts.get(reason.fromAccountId)?.name ?? reason.fromAccountId,
          })
        : t('{{reason}} since {{date}}', {
            reason: labels[reason.reason],
            date: formatDate(reason.since),
          })}
    </Note>
  ));
}
