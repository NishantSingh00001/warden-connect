'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const { parseTarget, fetchRepoFiles } = require('../core/githubFetch');
const { auditRepo } = require('../core/audit');

test('parseTarget: parses owner/repo', () => {
  assert.deepEqual(parseTarget('NishantSingh00001/Private-Ledger'), {
    owner: 'NishantSingh00001', repo: 'Private-Ledger', ref: null
  });
});

test('parseTarget: parses owner/repo@ref', () => {
  assert.deepEqual(parseTarget('owner/repo@develop'), { owner: 'owner', repo: 'repo', ref: 'develop' });
});

test('parseTarget: parses a full github.com URL', () => {
  assert.deepEqual(parseTarget('https://github.com/owner/repo'), { owner: 'owner', repo: 'repo', ref: null });
  assert.deepEqual(parseTarget('https://github.com/owner/repo.git'), { owner: 'owner', repo: 'repo', ref: null });
});

test('parseTarget: throws on unparseable input', () => {
  assert.throws(() => parseTarget('not-a-repo'));
});

// Mock GitHub's REST tree API + the raw.githubusercontent.com CDN so the full
// fetch -> filter -> checks pipeline can be tested without live network calls.
function mockGithub({ defaultBranch = 'main', tree, rawFiles }) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('api.github.com/repos/') && !u.includes('/git/trees/')) {
      return { ok: true, json: async () => ({ default_branch: defaultBranch }) };
    }
    if (u.includes('/git/trees/')) {
      return { ok: true, json: async () => ({ tree }) };
    }
    if (u.startsWith('https://raw.githubusercontent.com/')) {
      const path = decodeURIComponent(u.split(`/${defaultBranch}/`)[1] || '');
      if (path in rawFiles) return { ok: true, text: async () => rawFiles[path] };
      return { ok: false };
    }
    throw new Error(`Unexpected fetch in test: ${u}`);
  };
  return () => { globalThis.fetch = original; };
}

test('fetchRepoFiles: filters by the same skip rules as the CLI walker', async () => {
  const restore = mockGithub({
    tree: [
      { type: 'blob', path: 'index.html', size: 100 },
      { type: 'blob', path: 'node_modules/left-pad/index.js', size: 50 },
      { type: 'blob', path: 'logo.png', size: 10 },
      { type: 'blob', path: 'test/fixture.js', size: 10 },
      { type: 'tree', path: 'src' }
    ],
    rawFiles: { 'index.html': '<html></html>' }
  });
  try {
    const { files, meta } = await fetchRepoFiles('owner/repo');
    assert.deepEqual(files.map((f) => f.relPath), ['index.html']);
    assert.equal(meta.target, 'owner/repo@main');
  } finally {
    restore();
  }
});

test('auditRepo: end-to-end finds the client-side pro-gate via the GitHub pipeline', async () => {
  const restore = mockGithub({
    tree: [{ type: 'blob', path: 'index.html', size: 200 }],
    rawFiles: { 'index.html': `localStorage.getItem("pl_pro")` }
  });
  try {
    const { findings, meta } = await auditRepo('owner/repo');
    assert.equal(findings.length, 1);
    assert.equal(findings[0].check, 'paid-features-unchecked-on-server');
    assert.equal(meta.fileCount, 1);
  } finally {
    restore();
  }
});
