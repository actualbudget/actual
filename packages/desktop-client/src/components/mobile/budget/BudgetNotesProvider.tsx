import { createContext, useContext } from 'react';
import type { PropsWithChildren } from 'react';

import { q } from '@actual-app/core/shared/query';
import type {
  CategoryGroupEntity,
  NoteEntity,
} from '@actual-app/core/types/models';

import { useQuery } from '#hooks/useQuery';

const BudgetNotesContext = createContext<ReadonlyMap<string, string> | null>(
  null,
);

type BudgetNotesProviderProps = PropsWithChildren<{
  categoryGroups: CategoryGroupEntity[];
  month: string;
}>;

export function BudgetNotesProvider({
  categoryGroups,
  month,
  children,
}: BudgetNotesProviderProps) {
  const { data } = useQuery<NoteEntity>(() => {
    const noteIds = categoryGroups.flatMap(group => [
      group.id,
      ...(group.categories ?? []).flatMap(category => [
        category.id,
        `${category.id}-${month}`,
      ]),
    ]);

    return noteIds.length
      ? q('notes')
          .filter({ id: { $oneof: noteIds } })
          .select(['id', 'note'])
      : null;
  }, [categoryGroups, month]);
  const notesById = new Map(data?.map(({ id, note }) => [id, note]));

  return (
    <BudgetNotesContext.Provider value={notesById}>
      {children}
    </BudgetNotesContext.Provider>
  );
}

export function useBudgetNote(id: string) {
  const notesById = useContext(BudgetNotesContext);
  if (!notesById) {
    throw new Error('useBudgetNote must be used within a BudgetNotesProvider');
  }
  return notesById.get(id) ?? null;
}
