// Netlify site name (from the `netlify/<site>/deploy-preview` status context)
// to the GitHub environment its previews are deployed to.
const SITE_ENVIRONMENTS = {
  actualbudget: 'Demo preview',
  'actualbudget-storybook': 'Storybook preview',
  'actualbudget-website': 'Website preview',
};

/**
 * Maps a Netlify deploy-preview commit status to a GitHub deployment state.
 *
 * Netlify posts a `pending` status when a preview starts building and a
 * `success` status when it is done. A ready preview's `target_url` is the
 * preview itself (e.g. `https://deploy-preview-123.demo.actualbudget.org`);
 * a canceled deploy (nothing in that site changed) still reports `success`
 * but links to app.netlify.com.
 *
 * @param {{context: string, state: string, target_url?: string | null}} status
 * @returns {{environment: string, state: string, environmentUrl?: string, logUrl?: string} | null}
 *   `null` when the status is not a Netlify deploy preview.
 */
export function getPreviewDeployment(status) {
  const site = status.context.match(/^netlify\/(.+)\/deploy-preview$/)?.[1];
  if (!site) {
    return null;
  }

  const environment = SITE_ENVIRONMENTS[site] ?? `${site} preview`;
  const url = status.target_url ?? undefined;
  switch (status.state) {
    case 'pending':
      return { environment, state: 'in_progress', logUrl: url };
    case 'success':
      return url?.startsWith('https://deploy-preview-')
        ? { environment, state: 'success', environmentUrl: url }
        : { environment, state: 'inactive', logUrl: url };
    default:
      return { environment, state: 'failure', logUrl: url };
  }
}

/**
 * Mirrors a Netlify deploy-preview commit status as a GitHub deployment, so
 * the PR shows a "View deployment" link for each preview.
 *
 * The deployment is created when Netlify starts building, and updated when
 * the preview is ready. A successful deployment marks the environment's older
 * deployments inactive, so the PR always links to the newest preview of each
 * site. A canceled deploy marks only its own deployment inactive, so the
 * previous preview of that site stays listed.
 *
 * @param {object} options
 * @param {any} options.github Octokit client from actions/github-script.
 * @param {string} options.owner
 * @param {string} options.repo
 * @param {{sha: string, context: string, state: string, target_url?: string | null, description?: string | null}} options.status
 *   The `status` event payload.
 * @param {(message: string) => void} [options.log]
 */
export async function updatePreviewDeployment({
  github,
  owner,
  repo,
  status,
  log,
}) {
  const preview = getPreviewDeployment(status);
  if (!preview) {
    log?.(`Ignoring status "${status.context}".`);
    return;
  }

  const { data: existing } = await github.rest.repos.listDeployments({
    owner,
    repo,
    sha: status.sha,
    environment: preview.environment,
    per_page: 1,
  });

  let deployment = existing[0];
  if (!deployment) {
    if (preview.state === 'inactive') {
      log?.(`${preview.environment}: canceled before it started, skipping.`);
      return;
    }

    ({ data: deployment } = await github.rest.repos.createDeployment({
      owner,
      repo,
      ref: status.sha,
      environment: preview.environment,
      description: 'Netlify deploy preview',
      auto_merge: false,
      required_contexts: [],
      transient_environment: true,
      production_environment: false,
    }));
  }

  await github.rest.repos.createDeploymentStatus({
    owner,
    repo,
    deployment_id: deployment.id,
    state: preview.state,
    environment_url: preview.environmentUrl,
    log_url: preview.logUrl,
    description: status.description?.slice(0, 140) ?? undefined,
  });
  log?.(
    `${preview.environment}: ${preview.state}${
      preview.environmentUrl ? ` (${preview.environmentUrl})` : ''
    }`,
  );
}
