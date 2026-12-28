import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Removes node-gyp, and the packages only node-gyp needs, from an installed
 * node_modules folder.
 *
 * Yarn installs node-gyp next to every package that may compile native code
 * on install, so it lands in production installs with its whole dependency
 * tree. Nothing uses it once the native modules are built, so the Docker
 * images drop it before node_modules is copied into the final stage.
 *
 * Usage: node bin/remove-node-gyp.mts <package directory> <node_modules>
 */

type Manifest = {
  name?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

function readManifest(packageDirectory: string): Manifest {
  return JSON.parse(
    fs.readFileSync(path.join(packageDirectory, 'package.json'), 'utf8'),
  );
}

function isInstalledPackage(directory: string): boolean {
  return fs.existsSync(path.join(directory, 'package.json'));
}

/**
 * Finds where a dependency of the package in `fromDirectory` is installed,
 * looking where Node does: the package's own node_modules folder first, then
 * each one above it.
 */
function findInstalled(
  name: string,
  fromDirectory: string,
  nodeModulesPath: string,
): string | null {
  let directory = fromDirectory;
  while (directory.startsWith(nodeModulesPath + path.sep)) {
    const nested = path.join(directory, 'node_modules', name);
    if (isInstalledPackage(nested)) {
      return nested;
    }
    directory = path.dirname(directory);
  }

  const hoisted = path.join(nodeModulesPath, name);
  return isInstalledPackage(hoisted) ? hoisted : null;
}

/** Adds every package the manifest depends on, directly or not, to `collected`. */
function collectDependencies(
  manifest: Manifest,
  fromDirectory: string,
  nodeModulesPath: string,
  collected: Set<string>,
) {
  const names = Object.keys({
    ...manifest.dependencies,
    ...manifest.optionalDependencies,
    ...manifest.peerDependencies,
  });

  for (const name of names) {
    const installed = findInstalled(name, fromDirectory, nodeModulesPath);
    if (installed && !collected.has(installed)) {
      collected.add(installed);
      collectDependencies(
        readManifest(installed),
        installed,
        nodeModulesPath,
        collected,
      );
    }
  }
}

function findNodeGypInstalls(nodeModulesPath: string): string[] {
  return fs
    .readdirSync(nodeModulesPath, { recursive: true, encoding: 'utf8' })
    .filter(entry => path.basename(entry) === 'node-gyp')
    .map(entry => path.join(nodeModulesPath, entry))
    .filter(
      directory =>
        isInstalledPackage(directory) &&
        readManifest(directory).name === 'node-gyp',
    );
}

/**
 * Deletes node-gyp and its dependencies from `nodeModulesPath`, keeping any
 * package that the dependencies of the package in `packageDirectory` also
 * need. Returns the deleted package directories.
 */
export function removeNodeGyp(
  packageDirectory: string,
  nodeModulesPath: string,
): string[] {
  const nodeModules = path.resolve(nodeModulesPath);

  const neededAtRuntime = new Set<string>();
  collectDependencies(
    readManifest(packageDirectory),
    nodeModules,
    nodeModules,
    neededAtRuntime,
  );

  const neededByNodeGyp = new Set<string>();
  for (const nodeGyp of findNodeGypInstalls(nodeModules)) {
    neededByNodeGyp.add(nodeGyp);
    collectDependencies(
      readManifest(nodeGyp),
      nodeGyp,
      nodeModules,
      neededByNodeGyp,
    );
  }

  const removed = [...neededByNodeGyp].filter(
    directory => !neededAtRuntime.has(directory),
  );
  for (const directory of removed) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
  return removed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [packageDirectory, nodeModulesPath] = process.argv.slice(2);
  if (!packageDirectory || !nodeModulesPath) {
    console.error(
      'Usage: node bin/remove-node-gyp.mts <package directory> <node_modules>',
    );
    process.exit(1);
  }

  const removed = removeNodeGyp(packageDirectory, nodeModulesPath);
  console.log(
    `Removed ${removed.length} build-only packages from ${nodeModulesPath}`,
  );
}
