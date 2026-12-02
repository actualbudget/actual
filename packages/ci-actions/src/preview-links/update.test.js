import { describe, expect, it, vi } from 'vitest';

import {
  findReadyPreviews,
  updatePreviewLinks,
  upsertPreviewLinks,
} from './update.mjs';

const DEMO = 'https://deploy-preview-42.demo.actualbudget.org';
const STORYBOOK =
  'https://deploy-preview-42--actualbudget-storybook.netlify.app';
const WEBSITE = 'https://deploy-preview-42.www.actualbudget.org';
const BODY = '## Description\n\nStuff\n\n<!--- actual-bot-sections --->\n';

function status(site, state, targetUrl) {
  return {
    context: `netlify/${site}/deploy-preview`,
    state,
    target_url: targetUrl,
  };
}

const building = site =>
  status(site, 'pending', `https://app.netlify.com/projects/${site}/deploys/1`);
const canceled = site =>
  status(site, 'success', `https://app.netlify.com/projects/${site}/deploys/1`);

describe('findReadyPreviews', () => {
  it('only lists previews whose latest status is a ready deploy', () => {
    const ready = findReadyPreviews([
      status('actualbudget', 'success', DEMO),
      building('actualbudget-website'),
      canceled('actualbudget-storybook'),
      building('actualbudget'),
      { context: 'ci/build', state: 'success', target_url: DEMO },
    ]);
    expect(ready).toEqual(new Map([[42, new Map([['Demo', DEMO]])]]));
  });

  it('ignores an older ready status when a newer one is building', () => {
    const ready = findReadyPreviews([
      building('actualbudget'),
      status('actualbudget', 'success', DEMO),
    ]);
    expect(ready).toEqual(new Map());
  });
});

describe('upsertPreviewLinks', () => {
  it('adds the section after the bot marker', () => {
    expect(upsertPreviewLinks(BODY, new Map([['Demo', DEMO]]))).toBe(
      `${BODY}\n<!--- netlify-preview-links start --->\n### 🔗 Preview builds\n\n- **Demo:** ${DEMO}\n<!--- netlify-preview-links end --->`,
    );
  });

  it('adds the bot marker when the description has none', () => {
    expect(upsertPreviewLinks('Hello', new Map([['Demo', DEMO]]))).toMatch(
      /^Hello\n\n<!--- actual-bot-sections --->\n<hr \/>\n\n<!--- netlify-preview-links start --->/,
    );
  });

  it('keeps earlier links and sorts them', () => {
    const first = upsertPreviewLinks(BODY, new Map([['Demo', DEMO]]));
    const second = upsertPreviewLinks(
      first,
      new Map([
        ['Website', WEBSITE],
        ['Storybook', STORYBOOK],
      ]),
    );
    expect(second.match(/^- .*$/gm)).toEqual([
      `- **Demo:** ${DEMO}`,
      `- **Storybook:** ${STORYBOOK}`,
      `- **Website:** ${WEBSITE}`,
    ]);
    expect(second.match(/netlify-preview-links start/g)).toHaveLength(1);
  });

  it('leaves the description alone when nothing is ready', () => {
    expect(upsertPreviewLinks(BODY, new Map())).toBe(BODY);
  });

  it('does not change a description that is already up to date', () => {
    const body = upsertPreviewLinks(BODY, new Map([['Demo', DEMO]]));
    expect(upsertPreviewLinks(body, new Map([['Demo', DEMO]]))).toBe(body);
  });
});

describe('updatePreviewLinks', () => {
  function makeGitHub(statuses, body) {
    const update = vi.fn().mockResolvedValue({});
    const get = vi.fn().mockResolvedValue({ data: { body } });
    return {
      update,
      get,
      github: {
        paginate: vi.fn().mockResolvedValue(statuses),
        rest: {
          repos: { listCommitStatusesForRef: vi.fn() },
          pulls: { get, update },
        },
      },
    };
  }

  it('updates the PR the ready previews belong to', async () => {
    const { github, get, update } = makeGitHub(
      [status('actualbudget', 'success', DEMO)],
      BODY,
    );
    await updatePreviewLinks({ github, owner: 'o', repo: 'r', sha: 'abc' });

    expect(get).toHaveBeenCalledWith({
      owner: 'o',
      repo: 'r',
      pull_number: 42,
    });
    expect(update).toHaveBeenCalledWith({
      owner: 'o',
      repo: 'r',
      pull_number: 42,
      body: expect.stringContaining(`- **Demo:** ${DEMO}`),
    });
  });

  it('does not touch any PR when nothing is ready yet', async () => {
    const { github, get, update } = makeGitHub(
      [building('actualbudget')],
      BODY,
    );
    await updatePreviewLinks({ github, owner: 'o', repo: 'r', sha: 'abc' });

    expect(get).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('does not write a description that is already up to date', async () => {
    const body = upsertPreviewLinks(BODY, new Map([['Demo', DEMO]]));
    const { github, update } = makeGitHub(
      [status('actualbudget', 'success', DEMO)],
      body,
    );
    await updatePreviewLinks({ github, owner: 'o', repo: 'r', sha: 'abc' });

    expect(update).not.toHaveBeenCalled();
  });
});
