import test from 'node:test';
import assert from 'node:assert/strict';

import { auditRepo as auditRepoEsm } from '../extension/core/audit.mjs';
import { parseTarget as parseTargetEsm } from '../extension/core/githubFetch.mjs';

function mockGithub({ defaultBranch = 'main', tree, rawFiles }) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('api.github.com/repos/') && !u.includes('/git/trees/')) {
      return { ok: true, json: async () => ({ default_branch: defaultBranch }) };
    }
    if (u.includes('/git/trees/')) return { ok: true, json: async () => ({ tree }) };
    if (u.startsWith('https://raw.githubusercontent.com/')) {
      const path = decodeURIComponent(u.split(`/${defaultBranch}/`)[1] || '');
      if (path in rawFiles) return { ok: true, text: async () => rawFiles[path] };
      return { ok: false };
    }
    throw new Error(`Unexpected fetch in test: ${u}`);
  };
  return () => { globalThis.fetch = original; };
}

test('extension ESM core: parseTarget matches the CJS core behavior', () => {
  assert.deepEqual(parseTargetEsm('owner/repo@develop'), { owner: 'owner', repo: 'repo', ref: 'develop' });
  assert.deepEqual(parseTargetEsm('https://github.com/owner/repo'), { owner: 'owner', repo: 'repo', ref: null });
});

test('extension ESM core: finds the same pro-gate finding the CJS core does', async () => {
  const restore = mockGithub({
    tree: [{ type: 'blob', path: 'index.html', size: 200 }],
    rawFiles: { 'index.html': `localStorage.getItem("pl_pro")` }
  });
  try {
    const { findings } = await auditRepoEsm('owner/repo');
    assert.equal(findings.length, 1);
    assert.equal(findings[0].check, 'paid-features-unchecked-on-server');
  } finally {
    restore();
  }
});

test('extension ESM core: does not flag the grimoire_provider false-positive regression either', async () => {
  const restore = mockGithub({
    tree: [{ type: 'blob', path: 'js/providers.js', size: 50 }],
    rawFiles: { 'js/providers.js': `localStorage.getItem("grimoire_provider")` }
  });
  try {
    const { findings } = await auditRepoEsm('owner/repo');
    assert.equal(findings.length, 0);
  } finally {
    restore();
  }
});
