import { describe, expect, it, vi } from 'vitest';

import { createPreviewDeployment, getReadyPreview } from './update.mjs';

const SHA = '9b0ebee76d614863c1818b7cccba0cb2e718a4ab';
const DEMO = 'https://deploy-preview-42.demo.actualbudget.org';
const LOG = 'https://app.netlify.com/projects/actualbudget/deploys/1';

function status(state, targetUrl, site = 'actualbudget') {
  return {
    sha: SHA,
    context: `netlify/${site}/deploy-preview`,
    state,
    target_url: targetUrl,
  };
}

describe('getReadyPreview', () => {
  it('returns the environment and URL of a ready preview', () => {
    expect(getReadyPreview(status('success', DEMO))).toEqual({
      environment: 'Demo preview',
      url: DEMO,
    });
    expect(
      getReadyPreview(
        status(
          'success',
          'https://deploy-preview-42--actualbudget-storybook.netlify.app',
          'actualbudget-storybook',
        ),
      )?.environment,
    ).toBe('Storybook preview');
  });

  it('ignores building, canceled and failed previews', () => {
    expect(getReadyPreview(status('pending', LOG))).toBeNull();
    expect(getReadyPreview(status('success', LOG))).toBeNull();
    expect(getReadyPreview(status('failure', LOG))).toBeNull();
  });

  it('ignores statuses that are not Netlify deploy previews', () => {
    expect(
      getReadyPreview({
        context: 'ci/build',
        state: 'success',
        target_url: DEMO,
      }),
    ).toBeNull();
  });
});

describe('createPreviewDeployment', () => {
  function makeGitHub() {
    const rest = {
      createDeployment: vi.fn().mockResolvedValue({ data: { id: 7 } }),
      createDeploymentStatus: vi.fn().mockResolvedValue({}),
    };
    return { rest, github: { rest: { repos: rest } } };
  }

  it('creates a successful deployment linking to the preview', async () => {
    const { github, rest } = makeGitHub();
    await createPreviewDeployment({
      github,
      owner: 'o',
      repo: 'r',
      status: status('success', DEMO),
    });

    expect(rest.createDeployment).toHaveBeenCalledWith(
      expect.objectContaining({
        ref: SHA,
        environment: 'Demo preview',
        transient_environment: true,
        production_environment: false,
      }),
    );
    expect(rest.createDeploymentStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        deployment_id: 7,
        state: 'success',
        environment_url: DEMO,
      }),
    );
  });

  it('does nothing for a preview that is not ready', async () => {
    const { github, rest } = makeGitHub();
    await createPreviewDeployment({
      github,
      owner: 'o',
      repo: 'r',
      status: status('success', LOG),
    });

    expect(rest.createDeployment).not.toHaveBeenCalled();
  });
});
