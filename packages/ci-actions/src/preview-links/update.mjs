import { BOT_BOUNDARY_MARKER } from '#pr-description/check.mjs';

const START_MARKER = '<!--- netlify-preview-links start --->';
const END_MARKER = '<!--- netlify-preview-links end --->';
const BLOCK_PATTERN = new RegExp(`${START_MARKER}[\\s\\S]*?${END_MARKER}`);
const LINK_PATTERN = /^- \*\*(.+?):\*\* (\S+)$/gm;

// Netlify site name (from the `netlify/<site>/deploy-preview` status context)
// to the label shown in the PR description, in display order.
const SITE_LABELS = {
  actualbudget: 'Demo',
  'actualbudget-storybook': 'Storybook',
  'actualbudget-website': 'Website',
};
const LABEL_ORDER = Object.values(SITE_LABELS);

/**
 * Finds the Netlify deploy previews that are ready, grouped by PR number.
 *
 * Netlify reports each preview as a `netlify/<site>/deploy-preview` commit
 * status. Once a preview is ready, its `target_url` is the preview itself
 * (e.g. `https://deploy-preview-123.demo.actualbudget.org`); while building,
 * or when the deploy was canceled or failed, it points at app.netlify.com.
 *
 * @param {Array<{context: string, state: string, target_url?: string | null}>} statuses
 *   Commit statuses, newest first (as the GitHub API returns them).
 * @returns {Map<number, Map<string, string>>} PR number -> label -> URL
 */
export function findReadyPreviews(statuses) {
  const latest = new Map();
  for (const status of statuses) {
    if (!latest.has(status.context)) {
      latest.set(status.context, status);
    }
  }

  const ready = new Map();
  for (const status of latest.values()) {
    const site = status.context.match(/^netlify\/(.+)\/deploy-preview$/)?.[1];
    const prNumber = status.target_url?.match(
      /^https:\/\/deploy-preview-(\d+)[.-]/,
    )?.[1];
    if (!site || !prNumber || status.state !== 'success') {
      continue;
    }

    const pr = Number(prNumber);
    if (!ready.has(pr)) {
      ready.set(pr, new Map());
    }
    ready.get(pr).set(SITE_LABELS[site] ?? site, status.target_url);
  }
  return ready;
}

/**
 * Merges ready previews into the links section of a PR description.
 *
 * Links already in the description are kept, so a preview that Netlify
 * skipped for the latest commit (nothing in it changed) stays listed.
 *
 * @param {string} body The current PR description.
 * @param {Map<string, string>} readyLinks label -> URL
 * @returns {string} The new PR description (unchanged if nothing to add).
 */
export function upsertPreviewLinks(body, readyLinks) {
  const existingBlock = body.match(BLOCK_PATTERN)?.[0] ?? '';
  const links = new Map(
    [...existingBlock.matchAll(LINK_PATTERN)].map(([, label, url]) => [
      label,
      url,
    ]),
  );
  for (const [label, url] of readyLinks) {
    links.set(label, url);
  }
  if (links.size === 0) {
    return body;
  }

  const rank = label =>
    LABEL_ORDER.indexOf(label) + 1 || LABEL_ORDER.length + 1;
  const block = [
    START_MARKER,
    '### 🔗 Preview builds',
    '',
    ...[...links]
      .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
      .map(([label, url]) => `- **${label}:** ${url}`),
    END_MARKER,
  ].join('\n');

  if (existingBlock) {
    return body.replace(BLOCK_PATTERN, block);
  }
  if (body.trim().length === 0) {
    return block;
  }

  const separator = body.endsWith('\n') ? '\n' : '\n\n';
  const boundary = body.includes(BOT_BOUNDARY_MARKER)
    ? ''
    : `${BOT_BOUNDARY_MARKER}\n<hr />\n\n`;
  return `${body}${separator}${boundary}${block}`;
}

/**
 * Adds the ready Netlify preview links of a commit to its PR descriptions.
 *
 * Reads every status of the commit, so concurrent runs for the same commit
 * can't drop a link.
 *
 * @param {object} options
 * @param {any} options.github Octokit client from actions/github-script.
 * @param {string} options.owner
 * @param {string} options.repo
 * @param {string} options.sha The commit whose statuses to read.
 * @param {(message: string) => void} [options.log]
 */
export async function updatePreviewLinks({ github, owner, repo, sha, log }) {
  const statuses = await github.paginate(
    github.rest.repos.listCommitStatusesForRef,
    { owner, repo, ref: sha, per_page: 100 },
  );
  const ready = findReadyPreviews(statuses);

  for (const [pr, readyLinks] of ready) {
    const { data } = await github.rest.pulls.get({
      owner,
      repo,
      pull_number: pr,
    });
    const body = data.body ?? '';
    const nextBody = upsertPreviewLinks(body, readyLinks);
    if (nextBody === body) {
      log?.(`PR #${pr}: preview links are up to date.`);
      continue;
    }

    await github.rest.pulls.update({
      owner,
      repo,
      pull_number: pr,
      body: nextBody,
    });
    log?.(`PR #${pr}: updated preview links.`);
  }
}
