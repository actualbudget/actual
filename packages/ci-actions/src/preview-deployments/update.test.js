import { describe, expect, it, vi } from 'vitest';

import { getPreviewDeployment, updatePreviewDeployment } from './update.mjs';

const SHA = '9b0ebee76d614863c1818b7cccba0cb2e718a4ab';
const DEMO = 'https://deploy-preview-42.demo.actualbudget.org';
const LOG = 'https://app.netlify.com/projects/actualbudget/deploys/1';

function status(state, targetUrl, site = 'actualbudget') {
  return {
    sha: SHA,
    context: `netlify/${site}/deploy-preview`,
    state,
    target_url: targetUrl,
    description: 'Deploy Preview ready!',
  };
}

describe('getPreviewDeployment', () => {
  it('maps a building preview to in_progress', () => {
    expect(getPreviewDeployment(status('pending', LOG))).toEqual({
      environment: 'Demo preview',
      state: 'in_progress',
      logUrl: LOG,
    });
  });

  it('maps a ready preview to success with its URL', () => {
    expect(getPreviewDeployment(status('success', DEMO))).toEqual({
      environment: 'Demo preview',
      state: 'success',
      environmentUrl: DEMO,
    });
  });

  it('maps a canceled preview to inactive', () => {
    expect(
      getPreviewDeployment(status('success', LOG, 'actualbudget-storybook')),
    ).toEqual({
      environment: 'Storybook preview',
      state: 'inactive',
      logUrl: LOG,
    });
  });

  it('maps a failed preview to failure', () => {
    expect(getPreviewDeployment(status('failure', LOG)).state).toBe('failure');
  });

  it('ignores statuses that are not Netlify deploy previews', () => {
    expect(
      getPreviewDeployment({ context: 'ci/build', state: 'success' }),
    ).toBeNull();
  });
});

describe('updatePreviewDeployment', () => {
  function makeGitHub(existing = []) {
    const rest = {
      listDeployments: vi.fn().mockResolvedValue({ data: existing }),
      createDeployment: vi.fn().mockResolvedValue({ data: { id: 7 } }),
      createDeploymentStatus: vi.fn().mockResolvedValue({}),
    };
    return { rest, github: { rest: { repos: rest } } };
  }

  function update(github, s) {
    return updatePreviewDeployment({
      github,
      owner: 'o',
      repo: 'r',
      status: s,
    });
  }

  it('creates a deployment when a preview starts building', async () => {
    const { github, rest } = makeGitHub();
    await update(github, status('pending', LOG));

    expect(rest.createDeployment).toHaveBeenCalledWith(
      expect.objectContaining({
        ref: SHA,
        environment: 'Demo preview',
        transient_environment: true,
        production_environment: false,
      }),
    );
    expect(rest.createDeploymentStatus).toHaveBeenCalledWith(
      expect.objectContaining({ deployment_id: 7, state: 'in_progress' }),
    );
  });

  it('marks the existing deployment successful with the preview URL', async () => {
    const { github, rest } = makeGitHub([{ id: 3 }]);
    await update(github, status('success', DEMO));

    expect(rest.createDeployment).not.toHaveBeenCalled();
    expect(rest.createDeploymentStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        deployment_id: 3,
        state: 'success',
        environment_url: DEMO,
      }),
    );
  });

  it('does not create a deployment for a canceled preview', async () => {
    const { github, rest } = makeGitHub();
    await update(github, status('success', LOG));

    expect(rest.createDeployment).not.toHaveBeenCalled();
    expect(rest.createDeploymentStatus).not.toHaveBeenCalled();
  });

  it('ignores other statuses', async () => {
    const { github, rest } = makeGitHub();
    await update(github, { ...status('success', DEMO), context: 'ci/build' });

    expect(rest.listDeployments).not.toHaveBeenCalled();
  });
});
