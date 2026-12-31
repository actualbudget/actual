// Artifact name (as uploaded by build.yml and electron-pr.yml) → row label.
// Artifacts not listed here are not compared.
const BUILDS = [
  ['actual-web', 'Web app'],
  ['Actual-mac-arm64.dmg', 'Desktop: macOS (Apple silicon)'],
  ['Actual-mac-x64.dmg', 'Desktop: macOS (Intel)'],
  ['Actual-windows-x64.exe', 'Desktop: Windows (x64)'],
  ['Actual-windows-arm64.exe', 'Desktop: Windows (arm64)'],
  ['Actual-windows-ia32.exe', 'Desktop: Windows (32-bit)'],
  ['actual-electron-windows-2022-appx', 'Desktop: Windows Store'],
  ['Actual-linux-x86_64.AppImage', 'Desktop: Linux (x64)'],
  ['Actual-linux-arm64.AppImage', 'Desktop: Linux (arm64)'],
  ['actual-android', 'Mobile: Android'],
  ['actual-ios', 'Mobile: iOS'],
  ['actual-api', 'npm: API'],
  ['actual-cli', 'npm: CLI'],
];

// Same markers as the bundle stats block this replaces, so PR bodies that
// already carry one get it swapped out.
const START = '<!--- bundlestats-action-comment key:combined start --->';
const END = '<!--- bundlestats-action-comment key:combined end --->';
const STALE = '<!--- build-sizes-stale --->';

/**
 * `base` and `head` map an artifact name to its size in bytes. Builds the PR
 * did not produce are left out; builds with no baseline show a dash.
 */
export function renderBuildSizes({ base, head, baseRef = 'base' }) {
  const rows = BUILDS.filter(([name]) => head[name] !== undefined).map(
    ([name, label]) =>
      `| ${label} | ${formatBytes(base[name])} | ${formatBytes(head[name])} | ${formatChange(base[name], head[name])} |`,
  );

  return [
    START,
    '### Build Sizes',
    '',
    `| Build | ${baseRef} | PR | Change |`,
    '| --- | --: | --: | --: |',
    ...rows,
    '',
    '<sub>Compressed size of each build as uploaded by CI.</sub>',
    END,
    '',
  ].join('\n');
}

function formatBytes(bytes) {
  if (bytes === undefined) {
    return '—';
  }
  const units = ['B', 'kB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit === 0 ? 0 : 2)} ${units[unit]}`;
}

function formatChange(base, head) {
  if (base === undefined) {
    return '—';
  }
  const diff = head - base;
  if (diff === 0) {
    return 'No change';
  }
  const sign = diff > 0 ? '+' : '-';
  const percent =
    base === 0
      ? ''
      : ` (${sign}${((Math.abs(diff) / base) * 100).toFixed(2)}%)`;
  return `${sign}${formatBytes(Math.abs(diff))}${percent}`;
}

/**
 * Flags the sizes block already in a PR body as out of date. Returns the body
 * unchanged when there is no block or it is already flagged. The next
 * successful comparison replaces the whole block, which clears the flag.
 */
export function markBuildSizesStale(body, runUrl) {
  if (!body.includes(START) || body.includes(STALE)) {
    return body;
  }
  const warning = [
    START,
    STALE,
    '> [!WARNING]',
    `> The size comparison [failed](${runUrl}) for the latest commit, so the numbers below are from an earlier commit and may be out of date.`,
    '',
  ].join('\n');
  return body.replace(START, () => warning);
}
