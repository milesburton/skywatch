import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveRequest } from '../deploy/serve.ts';

const root = mkdtempSync(path.join(tmpdir(), 'skywatch-serve-'));
mkdirSync(path.join(root, 'assets'));
writeFileSync(path.join(root, 'index.html'), '<!doctype html>');
writeFileSync(path.join(root, 'assets', 'index-abc.js'), 'x');

describe('static server', () => {
  it('serves the page uncached and hashed assets for a year', async () => {
    const page = await resolveRequest(root, 'GET', '/?scenario=02');
    expect(page.status).toBe(200);
    expect(page.headers['Cache-Control']).toBe('no-cache');
    expect(page.headers['Content-Type']).toMatch(/text\/html/);
    const asset = await resolveRequest(root, 'GET', '/assets/index-abc.js');
    expect(asset.headers['Cache-Control']).toMatch(/immutable/);
  });

  it('never leaves the folder it serves', async () => {
    expect((await resolveRequest(root, 'GET', '/../../etc/passwd')).status).toBe(404);
    expect((await resolveRequest(root, 'GET', '/%2e%2e/%2e%2e/etc/passwd')).status).toBe(404);
    expect((await resolveRequest(root, 'GET', '/assets')).status).toBe(404);
    expect((await resolveRequest(root, 'GET', '/missing.js')).status).toBe(404);
  });

  it('answers the health check and refuses writes', async () => {
    expect((await resolveRequest(root, 'GET', '/health')).status).toBe(200);
    expect((await resolveRequest(root, 'POST', '/')).status).toBe(405);
  });
});
