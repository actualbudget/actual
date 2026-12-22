import path from 'node:path';

type ExportTarget = string | null | { [key: string]: ExportTarget };

export type PackageManifest = {
  imports?: Record<string, ExportTarget>;
  exports?: ExportTarget;
};

/** Paths a package.json points at through `imports` and `exports`. */
export function findManifestPaths(
  manifestPath: string,
  { imports, exports }: PackageManifest,
): string[] {
  const packageDir = path.posix.dirname(manifestPath);
  return [...collectTargets(imports), ...collectTargets(exports)]
    .filter(target => target.startsWith('./'))
    .map(target => path.posix.join(packageDir, target));
}

function collectTargets(target: ExportTarget | undefined): string[] {
  if (typeof target === 'string') {
    return [target];
  }
  return Object.values(target ?? {}).flatMap(collectTargets);
}

/** Repo paths mentioned in backticks, e.g. `packages/loot-core/src/`. */
export function findDocPaths(markdown: string): string[] {
  const matches = markdown.matchAll(
    /`\/?((?:packages|scripts|bin|\.github|\.claude|\.agents|upcoming-release-notes)\/[\w./@*-]+)`/g,
  );
  return [...new Set([...matches].map(match => match[1]))];
}

/** Whether a path (which may contain `*`) matches at least one repo file. */
export function matchesRepoFile(repoPath: string, files: string[]): boolean {
  const pattern = repoPath
    .replace(/\/$/, '')
    .split('*')
    .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
    // Bundlers and Node loaders resolve a `.js` specifier to its `.ts` source
    .replace(/\\\.js$/, '\\.[jt]s');
  const regex = new RegExp(`^${pattern}(/|$)`);
  return files.some(file => regex.test(file));
}
