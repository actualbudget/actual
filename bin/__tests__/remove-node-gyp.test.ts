import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { removeNodeGyp } from '../remove-node-gyp.mts';

describe('removeNodeGyp', () => {
  let projectDirectory: string;
  let nodeModulesPath: string;

  function installPackage(
    location: string,
    dependencies: Record<string, string> = {},
  ) {
    const packageDirectory = path.join(nodeModulesPath, location);
    fs.mkdirSync(packageDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(packageDirectory, 'package.json'),
      JSON.stringify({ name: path.basename(location), dependencies }),
    );
  }

  function isInstalled(location: string) {
    return fs.existsSync(path.join(nodeModulesPath, location));
  }

  beforeEach(() => {
    projectDirectory = fs.mkdtempSync(
      path.join(os.tmpdir(), 'remove-node-gyp-'),
    );
    nodeModulesPath = path.join(projectDirectory, 'node_modules');

    fs.writeFileSync(
      path.join(projectDirectory, 'package.json'),
      JSON.stringify({ dependencies: { bcrypt: '*', jsonwebtoken: '*' } }),
    );
    installPackage('bcrypt', { 'node-gyp-build': '*' });
    installPackage('node-gyp-build');
    installPackage('jsonwebtoken', { semver: '*' });
    installPackage('semver');
  });

  afterEach(() => {
    fs.rmSync(projectDirectory, { recursive: true, force: true });
  });

  it('removes node-gyp and the packages only it depends on', () => {
    installPackage('node-gyp', { tar: '*', which: '*' });
    installPackage('tar', { minipass: '*' });
    installPackage('minipass');
    installPackage('node-gyp/node_modules/which');

    const removed = removeNodeGyp(projectDirectory, nodeModulesPath);

    expect(removed).toHaveLength(4);
    expect(isInstalled('node-gyp')).toBe(false);
    expect(isInstalled('tar')).toBe(false);
    expect(isInstalled('minipass')).toBe(false);
    expect(isInstalled('bcrypt')).toBe(true);
    expect(isInstalled('node-gyp-build')).toBe(true);
  });

  it('keeps node-gyp dependencies that the runtime dependencies also need', () => {
    installPackage('node-gyp', { semver: '*', tar: '*' });
    installPackage('tar');

    removeNodeGyp(projectDirectory, nodeModulesPath);

    expect(isInstalled('tar')).toBe(false);
    expect(isInstalled('semver')).toBe(true);
    expect(isInstalled('jsonwebtoken')).toBe(true);
  });

  it('keeps a nested copy that a runtime dependency resolves to', () => {
    installPackage('node-gyp', { semver: '*' });
    installPackage('jsonwebtoken/node_modules/semver');

    removeNodeGyp(projectDirectory, nodeModulesPath);

    expect(isInstalled('semver')).toBe(false);
    expect(isInstalled('jsonwebtoken/node_modules/semver')).toBe(true);
  });

  it('leaves everything in place when node-gyp is not installed', () => {
    installPackage('unrelated');

    const removed = removeNodeGyp(projectDirectory, nodeModulesPath);

    expect(removed).toEqual([]);
    expect(isInstalled('unrelated')).toBe(true);
    expect(isInstalled('bcrypt')).toBe(true);
  });
});
