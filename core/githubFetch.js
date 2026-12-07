'use strict';

// Same skip-list philosophy as Warden's local file walker, adapted to work off
// GitHub's tree API (which gives us size and type without downloading anything).
const SKIP_DIR_RE = /(^|\/)(node_modules|\.git|\.next|dist|build|out|coverage|\.vercel|\.netlify|vendor|\.turbo|\.cache)(\/|$)/i;
const SKIP_EXT_RE = /\.(png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot|pdf|zip|gz|mp4|mp3|wav|mov|lock|map)$/i;
const TEST_FILE_RE = /(^|\/)(__tests__|__mocks__|__fixtures__|fixtures|tests?|spec)(\/|$)|\.(test|spec)\.[jt]sx?$/i;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_FILES = 300; // hard cap so a huge repo can't blow the function's time/memory budget
const FETCH_CONCURRENCY = 10;

function parseTarget(input) {
  // Accepts "owner/repo", "owner/repo@ref", or a full github.com URL.
  let s = input.trim();
  const urlMatch = s.match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  if (urlMatch) s = `${urlMatch[1]}/${urlMatch[2].replace(/\.git$/, '')}`;
  const [ownerRepo, ref] = s.split('@');
  const [owner, repo] = ownerRepo.split('/').filter(Boolean);
  if (!owner || !repo) throw new Error(`Could not parse a repo from "${input}". Use owner/repo.`);
  return { owner, repo: repo.replace(/\.git$/, ''), ref: ref || null };
}

function authHeaders() {
  const token = process.env.GITHUB_TOKEN;
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'warden-connect' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function getDefaultBranch(owner, repo) {
  const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`GitHub repo lookup failed (${res.status}): ${owner}/${repo} — is it public and spelled correctly?`);
  const data = await res.json();
  return data.default_branch;
}

async function getFileList(owner, repo, ref) {
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
    { headers: authHeaders() }
  );
  if (!res.ok) throw new Error(`GitHub tree lookup failed (${res.status}) for ${owner}/${repo}@${ref}`);
  const data = await res.json();
  const entries = (data.tree || []).filter((e) => e.type === 'blob');
  return entries.filter((e) => {
    if (SKIP_DIR_RE.test(e.path)) return false;
    if (SKIP_EXT_RE.test(e.path)) return false;
    if (TEST_FILE_RE.test(e.path)) return false;
    if (typeof e.size === 'number' && e.size > MAX_FILE_BYTES) return false;
    return true;
  }).slice(0, MAX_FILES);
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Fetch a public (or token-accessible) repo's scannable files into the same
 * { relPath, content } shape Warden's checks already expect.
 */
async function fetchRepoFiles(target) {
  const { owner, repo, ref } = parseTarget(target);
  const branch = ref || (await getDefaultBranch(owner, repo));
  const entries = await getFileList(owner, repo, branch);

  const files = await mapWithConcurrency(entries, FETCH_CONCURRENCY, async (entry) => {
    const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${entry.path.split('/').map(encodeURIComponent).join('/')}`;
    try {
      const res = await fetch(rawUrl);
      if (!res.ok) return null;
      const content = await res.text();
      if (content.indexOf('\u0000') !== -1) return null; // binary sniff
      return { relPath: entry.path, content };
    } catch {
      return null;
    }
  });

  return {
    files: files.filter(Boolean),
    meta: { target: `${owner}/${repo}@${branch}`, fileCount: files.filter(Boolean).length }
  };
}

module.exports = { fetchRepoFiles, parseTarget };
