export const CONFLICT_LABEL = '⛓️‍💥 merge conflict';
export const READY_LABEL = ':mag: ready for review';

const MAINTAINER_ASSOCIATIONS = ['OWNER', 'MEMBER', 'COLLABORATOR'];

const QUERY = `
  query ($owner: String!, $repo: String!, $base: String!, $cursor: String) {
    repository(owner: $owner, name: $repo) {
      pullRequests(
        states: OPEN
        baseRefName: $base
        first: 50
        after: $cursor
      ) {
        pageInfo { hasNextPage endCursor }
        nodes {
          number
          mergeable
          authorAssociation
          author { __typename login }
          labels(first: 100) { nodes { name } }
        }
      }
    }
  }
`;

/**
 * @typedef {{
 *   number: number,
 *   mergeable: 'CONFLICTING' | 'MERGEABLE' | 'UNKNOWN',
 *   authorAssociation: string,
 *   author: {__typename: string, login: string} | null,
 *   labels: {nodes: {name: string}[]},
 * }} PullRequest
 */

async function listOpenPullRequests({ github, owner, repo, base }) {
  /** @type {PullRequest[]} */
  const pulls = [];
  let cursor = null;
  do {
    const { repository } = await github.graphql(QUERY, {
      owner,
      repo,
      base,
      cursor,
    });
    const { nodes, pageInfo } = repository.pullRequests;
    pulls.push(...nodes);
    cursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (cursor);
  return pulls;
}

/**
 * Decides what a pull request needs. The label records that the author was
 * already told, so each new conflict is announced once. A conflict on a PR
 * that isn't ready for review is left alone until the PR is.
 *
 * @param {PullRequest} pull
 * @returns {{label: 'add' | 'remove' | null, remind: boolean}}
 */
export function getConflictAction(pull) {
  const labels = pull.labels.nodes.map(label => label.name);
  const isLabeled = labels.includes(CONFLICT_LABEL);
  if (pull.mergeable === 'MERGEABLE' && isLabeled) {
    return { label: 'remove', remind: false };
  }
  if (
    pull.mergeable === 'CONFLICTING' &&
    !isLabeled &&
    labels.includes(READY_LABEL)
  ) {
    return {
      label: 'add',
      remind:
        pull.author?.__typename === 'User' &&
        !MAINTAINER_ASSOCIATIONS.includes(pull.authorAssociation),
    };
  }
  return { label: null, remind: false };
}

function renderReminder(login, base) {
  return `👋 Hi @${login}! This PR now has merge conflicts with \`${base}\`. Could you please resolve them and push the result? That makes it easier for us to review.`;
}

/**
 * Labels pull requests that are ready for review but conflict with the base branch, reminds
 * outside contributors to resolve the conflict, and removes the label once
 * they have.
 *
 * @param {object} options
 * @param {any} options.github Octokit client from actions/github-script.
 * @param {string} options.owner
 * @param {string} options.repo
 * @param {string} options.base
 * @param {(message: string) => void} [options.log]
 * @param {number} [options.attempts]
 * @param {number} [options.retryDelayMs]
 */
export async function updateMergeConflicts({
  github,
  owner,
  repo,
  base,
  log,
  attempts = 6,
  retryDelayMs = 20_000,
}) {
  // GitHub works out mergeability in the background after it is first asked
  // for, and reports UNKNOWN until then.
  let pulls = await listOpenPullRequests({ github, owner, repo, base });
  for (
    let attempt = 1;
    attempt < attempts && pulls.some(pull => pull.mergeable === 'UNKNOWN');
    attempt++
  ) {
    await new Promise(resolve => setTimeout(resolve, retryDelayMs));
    pulls = await listOpenPullRequests({ github, owner, repo, base });
  }

  const errors = [];
  for (const pull of pulls) {
    try {
      await updatePullRequest({ github, owner, repo, base, pull, log });
    } catch (error) {
      log?.(`#${pull.number}: failed, continuing with the other PRs.`);
      errors.push(error);
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, `${errors.length} PR(s) failed to update`);
  }
}

async function updatePullRequest({ github, owner, repo, base, pull, log }) {
  if (pull.mergeable === 'UNKNOWN') {
    log?.(`#${pull.number}: mergeability unknown, leaving it as is.`);
  }
  const { label, remind } = getConflictAction(pull);
  const issue = { owner, repo, issue_number: pull.number };

  if (label === 'remove') {
    await github.rest.issues.removeLabel({ ...issue, name: CONFLICT_LABEL });
    log?.(`#${pull.number}: conflicts resolved, label removed.`);
  } else if (label === 'add') {
    await github.rest.issues.addLabels({ ...issue, labels: [CONFLICT_LABEL] });
    log?.(`#${pull.number}: has conflicts, label added.`);
  }

  if (remind) {
    try {
      await github.rest.issues.createComment({
        ...issue,
        body: renderReminder(pull.author.login, base),
      });
    } catch (error) {
      // Without the label, the next run tries the reminder again.
      await github.rest.issues.removeLabel({ ...issue, name: CONFLICT_LABEL });
      throw error;
    }
    log?.(`#${pull.number}: reminded @${pull.author.login}.`);
  }
}
