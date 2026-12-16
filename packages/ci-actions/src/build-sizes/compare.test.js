import { describe, expect, it } from 'vitest';

import { markBuildSizesStale, renderBuildSizes } from './compare.mjs';

const MB = 1024 * 1024;

describe('renderBuildSizes', () => {
  it('lists the builds the PR produced with their change', () => {
    const body = renderBuildSizes({
      baseRef: 'master',
      base: {
        'actual-web': 10 * MB,
        'Actual-mac-arm64.dmg': 100 * MB,
        'actual-android': 12 * MB,
        'actual-api': 5 * MB,
      },
      head: {
        'actual-web': 11 * MB,
        'Actual-mac-arm64.dmg': 100 * MB,
        'actual-android': 12 * MB - 512,
        'actual-ios': 20 * MB,
        'build-stats': 123,
      },
    });

    expect(body).toContain('| Build | master | PR | Change |');
    expect(body).toContain(
      '| Web app | 10.00 MB | 11.00 MB | +1.00 MB (+10.00%) |',
    );
    expect(body).toContain(
      '| Desktop: macOS (Apple silicon) | 100.00 MB | 100.00 MB | No change |',
    );
    expect(body).toContain(
      '| Mobile: Android | 12.00 MB | 12.00 MB | -512 B (-0.00%) |',
    );
    // No baseline yet.
    expect(body).toContain('| Mobile: iOS | — | 20.00 MB | — |');
    // Not built for this PR, and not a build at all.
    expect(body).not.toContain('npm: API');
    expect(body).not.toContain('build-stats');
  });
});

describe('markBuildSizesStale', () => {
  const block = renderBuildSizes({ base: {}, head: { 'actual-web': MB } });
  const body = `My summary\n\n${block}`;

  it('adds a warning above the existing table, once', () => {
    const stale = markBuildSizesStale(body, 'https://example.com/run/1');

    expect(stale).toContain('My summary');
    expect(stale).toContain('| Web app |');
    expect(stale.indexOf('[!WARNING]')).toBeLessThan(
      stale.indexOf('### Build Sizes'),
    );
    expect(stale).toContain('[failed](https://example.com/run/1)');
    expect(markBuildSizesStale(stale, 'https://example.com/run/2')).toBe(stale);
  });

  it('leaves a body without a table alone', () => {
    expect(markBuildSizesStale('My summary', 'url')).toBe('My summary');
  });
});
