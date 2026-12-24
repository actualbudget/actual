import { describe, expect, it, vi } from 'vitest';

import {
  CONFLICT_LABEL,
  getConflictAction,
  READY_LABEL,
  updateMergeConflicts,
} from './update.mjs';

function pull(overrides = {}) {
  return {
    number: 1,
    mergeable: 'CONFLICTING',
    authorAssociation: 'CONTRIBUTOR',
    author: { __typename: 'User', login: 'someone' },
    labels: { nodes: [{ name: READY_LABEL }] },
    ...overrides,
  };
}

const labeled = {
  labels: { nodes: [{ name: READY_LABEL }, { name: CONFLICT_LABEL }] },
};

describe('getConflictAction', () => {
  it('labels and reminds on a new conflict', () => {
    expect(getConflictAction(pull())).toEqual({ label: 'add', remind: true });
  });

  it('stays quiet while a known conflict is unresolved', () => {
    expect(getConflictAction(pull(labeled))).toEqual({
      label: null,
      remind: false,
    });
  });

  it('removes the label once the conflict is resolved', () => {
    expect(
      getConflictAction(pull({ ...labeled, mergeable: 'MERGEABLE' })),
    ).toEqual({ label: 'remove', remind: false });
  });

  it('labels but does not remind maintainers and bots', () => {
    const quiet = { label: 'add', remind: false };
    expect(getConflictAction(pull({ authorAssociation: 'MEMBER' }))).toEqual(
      quiet,
    );
    expect(
      getConflictAction(
        pull({ author: { __typename: 'Bot', login: 'dependabot' } }),
      ),
    ).toEqual(quiet);
    expect(getConflictAction(pull({ author: null }))).toEqual(quiet);
  });

  it('ignores conflicts on PRs that are not ready for review', () => {
    expect(getConflictAction(pull({ labels: { nodes: [] } }))).toEqual({
      label: null,
      remind: false,
    });
  });

  it('removes the label even if the PR is no longer ready for review', () => {
    expect(
      getConflictAction(
        pull({
          mergeable: 'MERGEABLE',
          labels: { nodes: [{ name: CONFLICT_LABEL }] },
        }),
      ),
    ).toEqual({ label: 'remove', remind: false });
  });

  it('ignores PRs whose mergeability is unknown', () => {
    const nothing = { label: null, remind: false };
    expect(getConflictAction(pull({ mergeable: 'UNKNOWN' }))).toEqual(nothing);
    expect(
      getConflictAction(pull({ ...labeled, mergeable: 'UNKNOWN' })),
    ).toEqual(nothing);
  });
});

describe('updateMergeConflicts', () => {
  function makeGitHub(...responses) {
    const issues = {
      addLabels: vi.fn().mockResolvedValue({}),
      removeLabel: vi.fn().mockResolvedValue({}),
      createComment: vi.fn().mockResolvedValue({}),
    };
    const graphql = vi.fn();
    for (const { nodes, endCursor = null } of responses) {
      graphql.mockResolvedValueOnce({
        repository: {
          pullRequests: {
            nodes,
            pageInfo: { hasNextPage: endCursor !== null, endCursor },
          },
        },
      });
    }
    return { issues, graphql, github: { graphql, rest: { issues } } };
  }

  const options = { owner: 'o', repo: 'r', base: 'master', retryDelayMs: 0 };

  it('handles every page of open PRs', async () => {
    const { github, graphql, issues } = makeGitHub(
      { nodes: [pull({ number: 1 })], endCursor: 'next' },
      { nodes: [pull({ number: 2, ...labeled, mergeable: 'MERGEABLE' })] },
    );
    await updateMergeConflicts({ github, ...options });

    expect(graphql).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ cursor: 'next' }),
    );
    expect(issues.addLabels).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ issue_number: 1, labels: [CONFLICT_LABEL] }),
    );
    expect(issues.createComment).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        issue_number: 1,
        body: expect.stringContaining('@someone'),
      }),
    );
    expect(issues.removeLabel).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ issue_number: 2, name: CONFLICT_LABEL }),
    );
  });

  it('asks again until GitHub has worked out mergeability', async () => {
    const { github, graphql, issues } = makeGitHub(
      { nodes: [pull({ mergeable: 'UNKNOWN' })] },
      { nodes: [pull()] },
    );
    await updateMergeConflicts({ github, ...options });

    expect(graphql).toHaveBeenCalledTimes(2);
    expect(issues.createComment).toHaveBeenCalledOnce();
  });

  it('gives up without touching PRs that stay unknown', async () => {
    const unknown = { nodes: [pull({ mergeable: 'UNKNOWN' })] };
    const { github, graphql, issues } = makeGitHub(unknown, unknown);
    await updateMergeConflicts({ github, ...options, attempts: 2 });

    expect(graphql).toHaveBeenCalledTimes(2);
    expect(issues.addLabels).not.toHaveBeenCalled();
    expect(issues.createComment).not.toHaveBeenCalled();
  });

  it('retries a failed reminder next time and still handles the other PRs', async () => {
    const { github, issues } = makeGitHub({
      nodes: [pull({ number: 1 }), pull({ number: 2 })],
    });
    issues.createComment.mockRejectedValueOnce(new Error('rate limited'));

    await expect(updateMergeConflicts({ github, ...options })).rejects.toThrow(
      '1 PR(s) failed to update',
    );

    expect(issues.removeLabel).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ issue_number: 1, name: CONFLICT_LABEL }),
    );
    expect(issues.createComment).toHaveBeenLastCalledWith(
      expect.objectContaining({ issue_number: 2 }),
    );
  });
});
