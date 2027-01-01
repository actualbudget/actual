import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe('rate limit', () => {
  let webRoot: string;
  let app: Express;

  beforeAll(async () => {
    webRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'actual-web-root-'));
    fs.writeFileSync(path.join(webRoot, 'index.html'), '<html></html>');
    fs.writeFileSync(path.join(webRoot, 'asset.js'), 'export {};');

    vi.stubEnv('ACTUAL_WEB_ROOT', webRoot);
    ({ app } = await import('./app'));
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    fs.rmSync(webRoot, { recursive: true, force: true });
  });

  it('still serves frontend files after the limit is used up', async () => {
    for (let i = 0; i < 500; i++) {
      await request(app).get('/mode').expect(200);
    }
    await request(app).get('/mode').expect(429);

    const res = await request(app).get('/asset.js').expect(200);
    expect(res.headers).not.toHaveProperty('ratelimit-remaining');
    expect(res.headers).toMatchObject({
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
      'content-security-policy': expect.stringContaining("default-src 'self'"),
    });
  });
});
