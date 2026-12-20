import { Trans } from 'react-i18next';

import type { FxTotal } from '@actual-app/core/types/models';

import { Note } from '#components/reports/reports/fx-impact/Note';

import type { ResultAccount } from './types';

export function Incomplete({
  total,
  accounts,
}: {
  total: FxTotal;
  accounts: Map<string, ResultAccount>;
}) {
  if (total.incompleteAccountIds.length === 0) return null;
  const names = total.incompleteAccountIds
    .map(id => accounts.get(id)?.name ?? id)
    .join(', ');
  return (
    <Note>
      <Trans>Incomplete: {{ names }}</Trans>
    </Note>
  );
}
