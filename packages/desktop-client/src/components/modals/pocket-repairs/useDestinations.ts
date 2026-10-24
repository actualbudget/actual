import { useCategories } from '#hooks/useCategories';

/** Live expense categories other than one, by name. */
export function useDestinations(exclude?: string) {
  const { data: categories } = useCategories();
  return (categories?.list ?? []).filter(
    c => !c.is_income && !c.tombstone && c.id !== exclude,
  );
}
