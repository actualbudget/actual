const fs = require('node:fs');
const path = require('node:path');

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;
const VI_MODULE_METHODS = new Set([
  'mock',
  'unmock',
  'doMock',
  'doUnmock',
  'importActual',
  'importMock',
]);

const importMaps = new Map();

function getImportMap(packageDir) {
  if (!importMaps.has(packageDir)) {
    const manifest = path.join(packageDir, 'package.json');
    importMaps.set(
      packageDir,
      fs.existsSync(manifest)
        ? (JSON.parse(fs.readFileSync(manifest, 'utf8')).imports ?? {})
        : {},
    );
  }
  return importMaps.get(packageDir);
}

function resolveSubpath(importMap, specifier) {
  let target = importMap[specifier];
  let wildcard = '';

  if (target === undefined) {
    const prefix = Object.keys(importMap)
      .filter(key => key.endsWith('*'))
      .map(key => key.slice(0, -1))
      .filter(prefix => specifier.startsWith(prefix))
      .sort((a, b) => b.length - a.length)[0];
    if (prefix === undefined) return null;
    target = importMap[prefix + '*'];
    wildcard = specifier.slice(prefix.length);
  }

  // Conditional entries resolve per platform, which a relative path can't do
  return typeof target === 'string' ? target.replaceAll('*', wildcard) : null;
}

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Prefer subpath imports (#path/to/module) over relative backtracked imports (../path/to/module), and relative imports (./module) over subpath imports for files next to a unit test',
    },
    fixable: 'code',
    schema: [],
    messages: {
      preferSubpathImport:
        'Use subpath import "{{subpath}}" instead of relative import "{{original}}"',
      preferRelativeImport:
        'Use relative import "{{relative}}" instead of subpath import "{{original}}" for a file in the same folder',
    },
  },

  createOnce(context) {
    let normalizedFilename;
    let srcDir;

    function getSubpathImport(importSource) {
      // Only transform backtracked imports
      if (!importSource.startsWith('../')) {
        return null;
      }

      const fileDir = path.dirname(normalizedFilename);
      const resolved = path.posix.join(fileDir, importSource);

      // Check that the resolved path is inside src/
      const srcRoot = srcDir.slice(0, -1);
      const relativeToSrc = path.posix.relative(srcRoot, resolved);
      if (
        relativeToSrc === '' ||
        relativeToSrc.startsWith('..') ||
        path.posix.isAbsolute(relativeToSrc)
      ) {
        return null;
      }

      // Get path relative to src/
      let subpath = relativeToSrc;

      // Strip file extensions
      subpath = subpath.replace(/\.(ts|tsx|js|jsx)$/, '');

      // Strip trailing /index
      subpath = subpath.replace(/\/index$/, '');

      return '#' + subpath;
    }

    function getSameFolderImport(importSource) {
      if (
        !TEST_FILE.test(normalizedFilename) ||
        !importSource.startsWith('#')
      ) {
        return null;
      }

      const packageDir = path.posix.dirname(srcDir);
      const resolved = resolveSubpath(getImportMap(packageDir), importSource);
      if (!resolved) return null;

      const testDir = path.posix.dirname(normalizedFilename);
      const target = path.posix
        .relative(testDir, path.posix.join(packageDir, resolved))
        .replace(/\.[jt]sx?$/, '')
        // A sibling folder's index is imported by the folder's name
        .replace(/(?<=.)\/index$/, '');

      return target.includes('/') || target === '..' ? null : './' + target;
    }

    function replaceSource(fixer, source, replacement) {
      const quote = source.raw[0];
      return fixer.replaceText(source, `${quote}${replacement}${quote}`);
    }

    function checkSameFolder(source) {
      if (!source || typeof source.value !== 'string') return;

      const relative = getSameFolderImport(source.value);
      if (!relative) return;

      context.report({
        node: source,
        messageId: 'preferRelativeImport',
        data: { relative, original: source.value },
        fix: fixer => replaceSource(fixer, source, relative),
      });
    }

    function checkAndReport(node, source) {
      if (!source || typeof source.value !== 'string') return;

      checkSameFolder(source);

      const subpath = getSubpathImport(source.value);
      if (!subpath) return;

      context.report({
        node: source,
        messageId: 'preferSubpathImport',
        data: {
          subpath,
          original: source.value,
        },
        fix: fixer => replaceSource(fixer, source, subpath),
      });
    }

    return {
      before() {
        normalizedFilename = context.filename.replace(/\\/g, '/');
        const pkgMatch = normalizedFilename.match(/packages\/[^/]+\/src\//);
        if (!pkgMatch) return false;
        srcDir = normalizedFilename.slice(
          0,
          pkgMatch.index + pkgMatch[0].length,
        );
      },
      ImportDeclaration(node) {
        checkAndReport(node, node.source);
      },
      ExportNamedDeclaration(node) {
        checkAndReport(node, node.source);
      },
      ExportAllDeclaration(node) {
        checkAndReport(node, node.source);
      },
      ImportExpression(node) {
        checkSameFolder(node.source);
      },
      TSImportType(node) {
        checkSameFolder(node.source ?? node.argument);
      },
      // vi.mock('#path') and friends take a module path as well
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type === 'MemberExpression' &&
          !callee.computed &&
          callee.object.type === 'Identifier' &&
          callee.object.name === 'vi' &&
          callee.property.type === 'Identifier' &&
          VI_MODULE_METHODS.has(callee.property.name)
        ) {
          checkSameFolder(node.arguments[0]);
        }
      },
    };
  },
};
