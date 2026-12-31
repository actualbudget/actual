import type { CleanupTemplate } from '@actual-app/core/types/models/cleanup-templates';

export function cleanupToNotes(
  cleanup: CleanupTemplate[],
  groupName: (groupId: string) => string | null,
): string {
  return cleanup
    .flatMap(row => {
      if (row.role === 'overspend') {
        const name = groupName(row.groupId);
        return name ? [`#cleanup ${name}`] : [];
      }
      let scope = '';
      if (row.groupId !== null) {
        const name = groupName(row.groupId);
        if (!name) return [];
        scope = `${name} `;
      }
      if (row.role === 'source') {
        return [`#cleanup ${scope}source`];
      }
      const weight = row.weight !== 1 ? ` ${row.weight}` : '';
      return [`#cleanup ${scope}sink${weight}`];
    })
    .join('\n');
}
