import { compareVersions } from 'compare-versions';

// The newest patch of each of the last `count` monthly releases, oldest
// first. Versions are `year.month.patch`; nightlies and other pre-releases
// are left out.
export function pickMonthlyReleases(
  versions: string[],
  count: number,
): string[] {
  const newestByMonth = new Map<string, string>();

  for (const version of versions) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) {
      continue;
    }

    const month = version.split('.').slice(0, 2).join('.');
    const newest = newestByMonth.get(month);
    if (!newest || compareVersions(version, newest) > 0) {
      newestByMonth.set(month, version);
    }
  }

  return [...newestByMonth.values()].sort(compareVersions).slice(-count);
}
