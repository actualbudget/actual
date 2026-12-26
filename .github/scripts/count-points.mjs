import { Octokit } from '@octokit/rest';
import { minimatch } from 'minimatch';
import pLimit from 'p-limit';

const limit = pLimit(50);

const CONFIG = {
  POINTS_PER_ISSUE_TRIAGE_ACTION: 1,
  POINTS_PER_ISSUE_CLOSING_ACTION: 1,
  POINTS_PER_RELEASE_PR: 4, // Awarded to whoever merges the release PR
  PR_CONTRIBUTION_POINTS: [
    { categories: ['Features'], points: 2 },
    { categories: ['Enhancements'], points: 2 },
    { categories: ['Bugfixes', 'Bugfix'], points: 3 },
    { categories: ['Maintenance'], points: 2 },
    { categories: ['Unknown'], points: 2 },
  ],
  // Point tiers for code changes (non-docs)
  CODE_PR_REVIEW_POINT_TIERS: [
    { minChanges: 500, points: 8 },
    { minChanges: 100, points: 6 },
    { minChanges: 10, points: 2 },
    { minChanges: 0, points: 1 },
  ],
  // Point tiers for docs changes (packages/docs/**)
  DOCS_PR_REVIEW_POINT_TIERS: [
    { minChanges: 2000, points: 6 },
    { minChanges: 200, points: 4 },
    { minChanges: 0, points: 2 },
  ],
  // Reviews of PRs that have been open this long earn multiplied points
  OLD_PR_AGE_MONTHS: 2,
  OLD_PR_REVIEW_MULTIPLIER: 2,
  EXCLUDED_FILES: [
    'yarn.lock',
    '.yarn/**/*',
    'packages/component-library/src/icons/**/*',
    'release-notes/**/*',
    'upcoming-release-notes/**/*',
  ],
  // Repositories to count points in; the first one is the main repository
  REPOS: [
    { repo: 'actual', base: 'master' },
    { repo: 'actual-gh-bot', base: 'main' },
  ],
  DOCS_FILES_PATTERNS: [
    'packages/docs/**/*',
    '!packages/docs/package.json',
    '.github/actions/docs-spelling/*',
  ],
};

/**
 * Parse category from release notes file content.
 * @param {string} content - The content of the release notes file.
 * @returns {string|null} The category or null if not found.
 */
function parseReleaseNotesCategory(content) {
  if (!content) return null;

  // Extract YAML front matter
  const frontMatterMatch = content.match(/^---\s*\n([\s\S]*?)\n---/);
  if (!frontMatterMatch) return null;

  // Extract category from front matter
  const categoryMatch = frontMatterMatch[1].match(/^category:\s*(.+)$/m);
  if (!categoryMatch) return null;

  return categoryMatch[1].trim();
}

/**
 * Get the category and points for a PR by reading its release notes file.
 * @param {Octokit} octokit - The Octokit instance.
 * @param {string} owner - Repository owner.
 * @param {string} repo - Repository name.
 * @param {string|null} releaseNoteBlobSha - The blob SHA of the release notes file, or null if not found.
 * @returns {Promise<Object>} Object with category and points.
 */
async function getPRCategoryAndPoints(
  octokit,
  owner,
  repo,
  releaseNoteBlobSha,
) {
  try {
    if (releaseNoteBlobSha) {
      const { data: blob } = await octokit.git.getBlob({
        owner,
        repo,
        file_sha: releaseNoteBlobSha,
      });

      const content = Buffer.from(blob.content, 'base64').toString('utf-8');
      const category = parseReleaseNotesCategory(content);
      const tier = CONFIG.PR_CONTRIBUTION_POINTS.find(e =>
        e.categories.includes(category),
      );

      if (tier) {
        return {
          category,
          points: tier.points,
        };
      }
    }
  } catch {
    // Do nothing
  }

  const unknownTier = CONFIG.PR_CONTRIBUTION_POINTS.find(e =>
    e.categories.includes('Unknown'),
  );
  return {
    category: 'Unknown',
    points: unknownTier.points,
  };
}

/**
 * Get the points multiplier for a review, based on how old the PR was when reviewed.
 * @param {string} prCreatedAt - ISO date the PR was opened.
 * @param {string} reviewedAt - ISO date the review was submitted.
 * @returns {number} The multiplier to apply to the review points.
 */
function getReviewMultiplier(prCreatedAt, reviewedAt) {
  const oldFrom = new Date(prCreatedAt);
  const day = oldFrom.getUTCDate();
  oldFrom.setUTCMonth(oldFrom.getUTCMonth() + CONFIG.OLD_PR_AGE_MONTHS);
  if (oldFrom.getUTCDate() !== day) {
    // The target month is shorter (e.g. Dec 31 + 2 months), so the date
    // overflowed into the next month: step back to the target month's last day
    oldFrom.setUTCDate(0);
  }
  return new Date(reviewedAt) >= oldFrom ? CONFIG.OLD_PR_REVIEW_MULTIPLIER : 1;
}

/**
 * Get the start and end dates for the last month.
 * @returns {Object} An object containing the start and end dates.
 */
function getLastMonthDates() {
  // Get data relating to the last month
  const now = new Date();
  // Always use UTC for calculations
  const firstDayOfLastMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0),
  );
  const since = process.env.START_DATE
    ? new Date(Date.parse(process.env.START_DATE))
    : firstDayOfLastMonth;

  // Calculate the end of the month for the since date in UTC
  const until = new Date(
    Date.UTC(
      since.getUTCFullYear(),
      since.getUTCMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    ),
  );

  return { since, until };
}

/**
 * Used for calculating the monthly points each core contributor has earned.
 * These are used for payouts depending.
 * @returns {Map} A map of contributor logins to their total points earned
 */
async function countContributorPoints() {
  const octokit = new Octokit({
    auth: process.env.GITHUB_TOKEN,
  });
  const owner = 'actualbudget';

  const { since, until } = getLastMonthDates();

  // Get organization members
  const { data: orgMembers } = await octokit.orgs.listMembers({
    org: owner,
  });
  const orgMemberLogins = new Set(orgMembers.map(member => member.login));

  // Initialize stats map with all org members
  const stats = new Map(
    Array.from(orgMemberLogins).map(login => [
      login,
      {
        codeReviews: [], // Will store objects with PR number and points for main repo changes
        docsReviews: [], // Will store objects with PR number and points for docs changes
        prContributions: [], // Will store objects with PR number, category, and points for PR author contributions
        labelRemovals: [],
        issueClosings: [],
        points: 0,
      },
    ]),
  );

  // Helper function to print statistics
  const printStats = (title, getValue, formatLine) => {
    console.log(`\n${title}:`);
    console.log('='.repeat(title.length + 1));

    const entries = Array.from(stats.entries())
      .map(([user, userStats]) => [user, getValue(userStats)])
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]);

    if (entries.length === 0) {
      console.log(`No ${title.toLowerCase()} found in the last month.`);
    } else {
      entries.forEach(([user, count]) => {
        console.log(formatLine(user, count));
      });
    }
  };

  for (const { repo, base } of CONFIG.REPOS) {
    // PR and issue numbers overlap between repositories, so qualify the
    // ones outside the main repository (e.g. `actual-gh-bot#12`)
    const ref = number =>
      repo === CONFIG.REPOS[0].repo ? `#${number}` : `${repo}#${number}`;

    // Get all PRs using search
    const searchQuery = `repo:${owner}/${repo} is:pr is:merged base:${base} merged:${since.toISOString()}..${until.toISOString()}`;
    const recentPRs = await octokit.paginate(
      'GET /search/issues',
      {
        q: searchQuery,
        per_page: 100,
        advanced_search: true,
      },
      response => response.data.filter(pr => pr.number),
    );

    // Get reviews and PR details for each PR
    await Promise.all(
      recentPRs.map(pr =>
        limit(async () => {
          const [reviews, modifiedFiles] = await Promise.all([
            octokit.paginate(octokit.pulls.listReviews, {
              owner,
              repo,
              pull_number: pr.number,
              per_page: 100,
            }),
            octokit.paginate(
              octokit.pulls.listFiles,
              {
                owner,
                repo,
                pull_number: pr.number,
                per_page: 100,
              },
              res => res.data,
            ),
          ]);

          const filteredFiles = modifiedFiles.filter(
            file =>
              !CONFIG.EXCLUDED_FILES.some(pattern =>
                minimatch(file.filename, pattern, { dot: true }),
              ),
          );

          const isDocsFile = file => {
            const positivePatterns = CONFIG.DOCS_FILES_PATTERNS.filter(
              p => !p.startsWith('!'),
            );
            const negativePatterns = CONFIG.DOCS_FILES_PATTERNS.filter(p =>
              p.startsWith('!'),
            );
            return (
              positivePatterns.some(p =>
                minimatch(file.filename, p, { dot: true }),
              ) &&
              negativePatterns.every(p =>
                minimatch(file.filename, p, { dot: true }),
              )
            );
          };

          const docsFiles = filteredFiles.filter(isDocsFile);
          const codeFiles = filteredFiles.filter(file => !isDocsFile(file));

          const docsChanges = docsFiles.reduce(
            (sum, file) => sum + file.additions + file.deletions,
            0,
          );
          const codeChanges = codeFiles.reduce(
            (sum, file) => sum + file.additions + file.deletions,
            0,
          );

          const docsPoints =
            docsChanges > 0
              ? (CONFIG.DOCS_PR_REVIEW_POINT_TIERS.find(
                  t => docsChanges >= t.minChanges,
                )?.points ?? 0)
              : 0;
          const codePoints =
            codeChanges > 0 || docsChanges === 0
              ? (CONFIG.CODE_PR_REVIEW_POINT_TIERS.find(
                  t => codeChanges >= t.minChanges,
                )?.points ?? 0)
              : 0;

          const isReleasePR = pr.title.match(/🔖.*\d+\.\d+\.\d+/);

          if (isReleasePR) {
            // release PRs are created by the github-actions bot so we attribute points to the merger
            const { data: prDetails } = await octokit.pulls.get({
              owner,
              repo,
              pull_number: pr.number,
            });

            if (prDetails.merged_by && stats.has(prDetails.merged_by.login)) {
              const mergerStats = stats.get(prDetails.merged_by.login);
              mergerStats.codeReviews.push({
                pr: ref(pr.number),
                points: CONFIG.POINTS_PER_RELEASE_PR,
                isReleaseMerger: true,
              });
              mergerStats.points += CONFIG.POINTS_PER_RELEASE_PR;
            }
          } else {
            // Award points to PR author if they are a core maintainer
            const prAuthor = pr.user?.login;
            if (prAuthor && orgMemberLogins.has(prAuthor)) {
              const isReleaseNoteFile = file =>
                file.filename.startsWith('upcoming-release-notes/') &&
                file.filename.endsWith('.md') &&
                file.filename !== 'upcoming-release-notes/README.md';
              const releaseNoteFile =
                modifiedFiles.find(
                  file =>
                    file.filename ===
                      `upcoming-release-notes/${pr.number}.md` &&
                    file.status !== 'removed',
                ) ??
                modifiedFiles.find(
                  file => file.status === 'added' && isReleaseNoteFile(file),
                );
              const categoryAndPoints = await getPRCategoryAndPoints(
                octokit,
                owner,
                repo,
                releaseNoteFile?.sha ?? null,
              );

              if (categoryAndPoints) {
                const authorStats = stats.get(prAuthor);
                authorStats.prContributions.push({
                  pr: ref(pr.number),
                  category: categoryAndPoints.category,
                  points: categoryAndPoints.points,
                });
                authorStats.points += categoryAndPoints.points;
              }
            }

            const uniqueReviewers = new Set();
            reviews.forEach(review => {
              if (
                review.state === 'APPROVED' &&
                stats.has(review.user?.login) &&
                !uniqueReviewers.has(review.user?.login)
              ) {
                const reviewer = review.user.login;
                uniqueReviewers.add(reviewer);
                const userStats = stats.get(reviewer);
                const multiplier = getReviewMultiplier(
                  pr.created_at,
                  review.submitted_at,
                );

                if (docsPoints > 0) {
                  userStats.docsReviews.push({
                    pr: ref(pr.number),
                    points: docsPoints * multiplier,
                  });
                  userStats.points += docsPoints * multiplier;
                }

                if (codePoints > 0) {
                  userStats.codeReviews.push({
                    pr: ref(pr.number),
                    points: codePoints * multiplier,
                  });
                  userStats.points += codePoints * multiplier;
                }
              }
            });
          }
        }),
      ),
    );

    // Get all issues with label events in the last month
    const issues = await octokit.paginate(octokit.issues.listForRepo, {
      owner,
      repo,
      state: 'all',
      sort: 'updated',
      direction: 'desc',
      per_page: 100,
      since: since.toISOString(),
    });

    // Get label events for each issue
    await Promise.all(
      issues.map(issue =>
        limit(async () => {
          const events = await octokit.paginate(
            octokit.issues.listEventsForTimeline,
            {
              owner,
              repo,
              issue_number: issue.number,
              per_page: 100,
            },
          );

          events
            .filter(event => {
              const createdAt = new Date(event.created_at);
              return (
                createdAt.getTime() > since.getTime() &&
                createdAt.getTime() <= until.getTime() &&
                stats.has(event.actor?.login)
              );
            })
            .forEach(event => {
              if (
                event.event === 'unlabeled' &&
                event.label?.name.toLowerCase() === 'needs triage'
              ) {
                const remover = event.actor.login;
                const userStats = stats.get(remover);
                userStats.labelRemovals.push(ref(issue.number));
                userStats.points += CONFIG.POINTS_PER_ISSUE_TRIAGE_ACTION;
              }

              if (
                event.event === 'closed' &&
                ['not_planned', 'duplicate'].includes(event.state_reason)
              ) {
                const closer = event.actor.login;
                const userStats = stats.get(closer);
                userStats.issueClosings.push(ref(issue.number));
                userStats.points += CONFIG.POINTS_PER_ISSUE_CLOSING_ACTION;
              }
            });
        }),
      ),
    );
  }

  // Print all statistics
  printStats(
    'Code Review Statistics',
    stats => stats.codeReviews.reduce((sum, r) => sum + r.points, 0),
    (user, count) =>
      `${user}: ${count} (PRs: ${stats
        .get(user)
        .codeReviews.map(r => {
          if (r.isReleaseMerger) {
            return `${r.pr} (${r.points}pts - Release Merger)`;
          }
          return `${r.pr} (${r.points}pts)`;
        })
        .join(', ')})`,
  );

  printStats(
    'Docs Review Statistics',
    stats => stats.docsReviews.reduce((sum, r) => sum + r.points, 0),
    (user, count) =>
      `${user}: ${count} (PRs: ${stats
        .get(user)
        .docsReviews.map(r => `${r.pr} (${r.points}pts)`)
        .join(', ')})`,
  );

  printStats(
    'PR Contribution Statistics',
    stats => stats.prContributions.reduce((sum, r) => sum + r.points, 0),
    (user, count) =>
      `${user}: ${count} (PRs: ${stats
        .get(user)
        .prContributions.map(r => `${r.pr} (${r.points}pts - ${r.category})`)
        .join(', ')})`,
  );

  printStats(
    '"Needs Triage" Label Removal Statistics',
    stats => stats.labelRemovals.length * CONFIG.POINTS_PER_ISSUE_TRIAGE_ACTION,
    (user, count) =>
      `${user}: ${count} (Issues: ${stats.get(user).labelRemovals.join(', ')})`,
  );

  printStats(
    'Issue Closing Statistics',
    stats =>
      stats.issueClosings.length * CONFIG.POINTS_PER_ISSUE_CLOSING_ACTION,
    (user, count) =>
      `${user}: ${count} (Issues: ${stats.get(user).issueClosings.join(', ')})`,
  );

  // Print points summary
  printStats(
    'Points Summary',
    stats => stats.points,
    (user, userPoints) => `${user}: ${userPoints}`,
  );

  // Calculate and print total points
  const totalPoints = Array.from(stats.values()).reduce(
    (sum, userStats) => sum + userStats.points,
    0,
  );
  console.log(`\nTotal points earned: ${totalPoints}`);

  // Return the points
  return new Map(
    Array.from(stats.entries()).map(([login, userStats]) => [
      login,
      userStats.points,
    ]),
  );
}

// Run the calculations
countContributorPoints().catch(console.error);
