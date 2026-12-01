// Runs `cap sync <platform>`. The sync downloads native dependencies (CocoaPods
// pulls release archives from GitHub), and a single failed download fails the
// whole build, so CI retries it a few times before giving up.
import { spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const platform = process.argv[2];
if (!platform) {
  console.error('Usage: cap-sync.mjs <ios|android>');
  process.exit(1);
}

const maxAttempts = process.env.CI ? 3 : 1;
const retryDelayMs = 15_000;

for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  const { status, error } = spawnSync('cap', ['sync', platform], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (error) {
    throw error;
  }
  if (status === 0) {
    process.exit(0);
  }
  if (attempt === maxAttempts) {
    process.exit(status ?? 1);
  }

  const delayMs = retryDelayMs * attempt;
  console.warn(
    `cap sync ${platform} failed (attempt ${attempt} of ${maxAttempts}), retrying in ${delayMs / 1000}s...`,
  );
  await sleep(delayMs);
}
