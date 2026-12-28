import { Trans } from 'react-i18next';

import type {
  CategoryEntity,
  CategoryGroupEntity,
} from '@actual-app/core/types/models';

type CategoryDeleteMessageProps = {
  category?: CategoryEntity;
  group?: CategoryGroupEntity;
};

export function CategoryDeleteMessage({
  category,
  group,
}: CategoryDeleteMessageProps) {
  return (
    <>
      {group ? (
        <Trans values={{ group: group.name }}>
          Categories in the group <strong>{'{{group}}'}</strong> are used by
          existing transactions or have a budgeted amount in at least one month.
        </Trans>
      ) : (
        <Trans values={{ category: category?.name }}>
          <strong>{'{{category}}'}</strong> is used by existing transactions or
          has a budgeted amount in at least one month.
        </Trans>
      )}{' '}
      <Trans>
        <strong>Are you sure you want to delete it?</strong> If so, you must
        select another category to transfer existing transactions and balance
        to.
      </Trans>
    </>
  );
}
