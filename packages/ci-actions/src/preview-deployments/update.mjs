// Netlify site name (from the `netlify/<site>/deploy-preview` status context)
// to the GitHub environment its previews are deployed to.
const SITE_ENVIRONMENTS = {
  actualbudget: 'Demo preview',
  'actualbudget-storybook': 'Storybook preview',
  'actualbudget-website': 'Website preview',
};

/**
 * Finds the ready preview a Netlify deploy-preview commit status reports.
 *
 * Netlify posts a `success` status when a preview is done. A ready preview's
 * `target_url` is the preview itself (e.g.
 * `https://deploy-preview-123.demo.actualbudget.org`); a canceled deploy
 * (nothing in that site changed) also reports `success` but links to
 * app.netlify.com.
 *
 * @param {{context: string, state: string, target_url?: string | null}} status
 * @returns {{environment: string, url: string} | null}
 *   `null` when the status is not a ready Netlify deploy preview.
 */
export function getReadyPreview(status) {
  const site = status.context.match(/^netlify\/(.+)\/deploy-preview$/)?.[1];
  const url = status.target_url;
  if (
    !site ||
    status.state !== 'success' ||
    !url?.startsWith('https://deploy-preview-')
  ) {
    return null;
  }

  return { environment: SITE_ENVIRONMENTS[site] ?? `${site} preview`, url };
}

/**
 * Records a ready Netlify deploy preview as a GitHub deployment, so the PR
 * shows a "View deployment" link for it.
 *
 * A successful deployment marks the environment's older deployments inactive,
 * so the PR links to the newest preview of each site. A site Netlify skipped
 * for the latest commit keeps its previous deployment.
 *
 * @param {object} options
 * @param {any} options.github Octokit client from actions/github-script.
 * @param {string} options.owner
 * @param {string} options.repo
 * @param {{sha: string, context: string, state: string, target_url?: string | null}} options.status
 *   The `status` event payload.
 * @param {(message: string) => void} [options.log]
 */
export async function createPreviewDeployment({
  github,
  owner,
  repo,
  status,
  log,
}) {
  const preview = getReadyPreview(status);
  if (!preview) {
    log?.(`"${status.context}" is not a ready deploy preview, skipping.`);
    return;
  }

  const { data: deployment } = await github.rest.repos.createDeployment({
    owner,
    repo,
    ref: status.sha,
    environment: preview.environment,
    description: 'Netlify deploy preview',
    auto_merge: false,
    required_contexts: [],
    transient_environment: true,
    production_environment: false,
  });

  await github.rest.repos.createDeploymentStatus({
    owner,
    repo,
    deployment_id: deployment.id,
    state: 'success',
    environment_url: preview.url,
  });
  log?.(`${preview.environment}: ${preview.url}`);
}
