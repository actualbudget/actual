import { describe, expect, it, vi } from 'vitest';

import { resolveBuildRun } from './resolve.mjs';

const SHA = 'adf5d198282218f06ce0a6cbe847bee66f483332';

function makeRun(id, overrides = {}) {
  return {
    id,
    head_sha: SHA,
    status: 'completed',
    conclusion: 'success',
    html_url: `https://github.com/actualbudget/actual/actions/runs/${id}`,
    ...overrides,
  };
}

function listing(...runs) {
  return { data: { workflow_runs: runs } };
}

function resolve(listWorkflowRuns, overrides = {}) {
  return resolveBuildRun({
    github: { rest: { actions: { listWorkflowRuns } } },
    owner: 'actualbudget',
    repo: 'actual',
    headSha: SHA,
    label: 'PR head',
    notFoundHint: 'build may still be running',
    timeoutMs: 1_000,
    sleep: vi.fn(),
    ...overrides,
  });
}

describe('resolveBuildRun', () => {
  it('selects the exact commit and rejects a stale API result', async () => {
    const staleRun = makeRun(30768952310, {
      head_sha: '4e5c0d5f87f1c4277b12a1811023a03db9ccb4b8',
    });
    const expectedRun = makeRun(32157684269);
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValue(listing(staleRun, expectedRun));
    const sleep = vi.fn();

    const run = await resolve(listWorkflowRuns, { sleep });

    expect(run).toBe(expectedRun);
    expect(listWorkflowRuns).toHaveBeenCalledOnce();
    expect(listWorkflowRuns.mock.calls[0][0]).not.toHaveProperty('branch');
    expect(sleep).not.toHaveBeenCalled();
  });

  // The API's `status=success` filter has been seen to drop runs that the
  // unfiltered `head_sha` query returns as completed/success (e.g. build run
  // 42831671550), so the resolver must filter on `conclusion` itself.
  it('does not rely on the API status filter', async () => {
    const listWorkflowRuns = vi.fn().mockResolvedValue(listing(makeRun(1)));

    await resolve(listWorkflowRuns);

    expect(listWorkflowRuns).toHaveBeenCalledWith({
      owner: 'actualbudget',
      repo: 'actual',
      workflow_id: 'build.yml',
      head_sha: SHA,
      per_page: 20,
    });
  });

  it('prefers a successful run over a newer failed one', async () => {
    const success = makeRun(1);
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValue(
        listing(makeRun(2, { conclusion: 'failure' }), success),
      );

    await expect(resolve(listWorkflowRuns)).resolves.toBe(success);
  });

  it('keeps waiting while a matching run is still in progress', async () => {
    const success = makeRun(1);
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValueOnce(listing())
      .mockResolvedValueOnce(
        listing(makeRun(1, { status: 'in_progress', conclusion: null })),
      )
      .mockResolvedValueOnce(listing(success));
    const sleep = vi.fn();

    await expect(resolve(listWorkflowRuns, { sleep })).resolves.toBe(success);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('keeps waiting when a failed run has a newer queued run', async () => {
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValueOnce(
        listing(
          makeRun(2, { status: 'queued', conclusion: null }),
          makeRun(1, { conclusion: 'cancelled' }),
        ),
      )
      .mockResolvedValueOnce(listing(makeRun(2)));
    const sleep = vi.fn();

    const run = await resolve(listWorkflowRuns, { sleep });

    expect(run.id).toBe(2);
    expect(sleep).toHaveBeenCalledOnce();
  });

  it('keeps waiting when an older run is in progress and a newer one failed', async () => {
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValueOnce(
        listing(
          makeRun(2, { conclusion: 'failure' }),
          makeRun(1, { status: 'in_progress', conclusion: null }),
        ),
      )
      .mockResolvedValueOnce(
        listing(makeRun(2, { conclusion: 'failure' }), makeRun(1)),
      );

    await expect(resolve(listWorkflowRuns)).resolves.toMatchObject({ id: 1 });
  });

  // Fork PR builds awaiting maintainer approval are reported as
  // `status: completed, conclusion: action_required` (e.g. build run
  // 41249789330); approval can still produce a successful build.
  it('keeps waiting on a build that awaits approval', async () => {
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValueOnce(
        listing(makeRun(1, { conclusion: 'action_required' })),
      )
      .mockResolvedValueOnce(listing(makeRun(1)));
    const sleep = vi.fn();

    await expect(resolve(listWorkflowRuns, { sleep })).resolves.toMatchObject({
      id: 1,
    });
    expect(sleep).toHaveBeenCalledOnce();
  });

  // Only known-terminal failures fail fast; anything else (awaiting approval,
  // a missing conclusion, a conclusion GitHub adds later) waits it out.
  it.each([
    ['no matching run ever appears', listing()],
    [
      'a build is never approved',
      listing(makeRun(1, { conclusion: 'action_required' })),
    ],
    [
      'a completed run has no conclusion',
      listing(makeRun(1, { conclusion: null })),
    ],
    [
      'a run has an unrecognised conclusion',
      listing(makeRun(1, { conclusion: 'something_new' })),
    ],
  ])('times out when %s', async (_, response) => {
    const listWorkflowRuns = vi.fn().mockResolvedValue(response);
    const now = vi.fn().mockReturnValueOnce(0).mockReturnValue(11);

    await expect(
      resolve(listWorkflowRuns, { timeoutMs: 10, now }),
    ).rejects.toThrow(/No successful build\.yml run found for PR head/);
  });

  it('logs runs for other commits but not matching unfinished ones', async () => {
    const log = vi.fn();
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValueOnce(
        listing(
          makeRun(3, { status: 'in_progress', conclusion: null }),
          makeRun(9, { head_sha: 'other' }),
        ),
      )
      .mockResolvedValueOnce(listing(makeRun(3)));

    await resolve(listWorkflowRuns, { log });

    const messages = log.mock.calls.map(([message]) => message);
    expect(messages).toContainEqual(
      expect.stringMatching(/Ignoring PR head build run 9: .*got other/),
    );
    expect(messages).not.toContainEqual(
      expect.stringMatching(/Ignoring .* run 3/),
    );
  });

  // The polling log is the main evidence when a comparison times out, so it
  // must say which run (if any) it is waiting on and why.
  it.each([
    ['no run for the commit exists', listing(), /\(no run yet\)/],
    [
      'only runs for other commits exist',
      listing(makeRun(9, { head_sha: 'other' })),
      /\(no run yet\)/,
    ],
    [
      'the run is queued',
      listing(makeRun(4, { status: 'queued', conclusion: null })),
      /\(run 4 is queued\)/,
    ],
    [
      'the run is in progress',
      listing(makeRun(4, { status: 'in_progress', conclusion: null })),
      /\(run 4 is in_progress\)/,
    ],
    [
      'the run awaits approval',
      listing(makeRun(4, { conclusion: 'action_required' })),
      /\(run 4 is awaiting approval\)/,
    ],
    [
      'a completed run has no conclusion',
      listing(makeRun(4, { conclusion: null })),
      /\(run 4 completed without a conclusion\)/,
    ],
    [
      'a newer run is queued after a failure',
      listing(
        makeRun(5, { status: 'queued', conclusion: null }),
        makeRun(4, { conclusion: 'failure' }),
      ),
      /\(run 5 is queued\)/,
    ],
  ])('logs why it is waiting when %s', async (_, response, reason) => {
    const log = vi.fn();
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(listing(makeRun(4)));

    await resolve(listWorkflowRuns, { log });

    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(
        new RegExp(
          `^No successful PR head build run yet ${reason.source} — sleeping \\d+s\\.$`,
        ),
      ),
    );
  });

  it('tells the reader how to recover from a failed build', async () => {
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValue(listing(makeRun(7, { conclusion: 'failure' })));

    await expect(resolve(listWorkflowRuns)).rejects.toThrow(
      /actions\/runs\/7\. Re-run that build, then re-run this workflow\.$/,
    );
  });

  it.each([
    'failure',
    'cancelled',
    'timed_out',
    'skipped',
    'stale',
    'startup_failure',
  ])(
    'fails immediately when every matching run finished with %s',
    async conclusion => {
      const listWorkflowRuns = vi
        .fn()
        .mockResolvedValue(listing(makeRun(7, { conclusion })));
      const sleep = vi.fn();

      await expect(resolve(listWorkflowRuns, { sleep })).rejects.toThrow(
        /build\.yml run 7 for PR head finished without success/,
      );
      expect(listWorkflowRuns).toHaveBeenCalledOnce();
      expect(sleep).not.toHaveBeenCalled();
    },
  );

  it('ignores finished runs for other commits when deciding to fail', async () => {
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValueOnce(
        listing(makeRun(9, { head_sha: 'other', conclusion: 'failure' })),
      )
      .mockResolvedValueOnce(listing(makeRun(1)));

    await expect(resolve(listWorkflowRuns)).resolves.toMatchObject({ id: 1 });
  });

  it('rejects a missing commit SHA without querying', async () => {
    const listWorkflowRuns = vi.fn();

    await expect(resolve(listWorkflowRuns, { headSha: '' })).rejects.toThrow(
      /without a commit SHA/,
    );
    expect(listWorkflowRuns).not.toHaveBeenCalled();
  });

  it('returns nothing for an optional workflow that never ran', async () => {
    const listWorkflowRuns = vi.fn().mockResolvedValue(listing());
    const sleep = vi.fn();

    await expect(
      resolve(listWorkflowRuns, { optional: true, sleep }),
    ).resolves.toBeUndefined();
    expect(sleep).not.toHaveBeenCalled();
  });

  it('still waits for an optional workflow that has started', async () => {
    const listWorkflowRuns = vi
      .fn()
      .mockResolvedValueOnce(
        listing(makeRun(1, { status: 'in_progress', conclusion: null })),
      )
      .mockResolvedValueOnce(listing(makeRun(1)));

    await expect(
      resolve(listWorkflowRuns, { optional: true }),
    ).resolves.toMatchObject({ id: 1 });
  });
});
