'use strict';
// Public web form endpoint. It holds no paid-provider key and calls no AI model: it only
// reads a public GitHub repo and runs the deterministic checks, so no auth is needed.
// It is still rate limited per IP and takes a tiny, allow-listed JSON body.
const { auditRepo } = require('../core/audit');
const { toChatText, sortFindings } = require('../core/report');

const REPO_RE = /^[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}(@[A-Za-z0-9._\/-]{1,100})?$/;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 5;
const hits = new Map();

function limited(ip, now = Date.now()) {
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) { hits.set(ip, recent); return true; }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return false;
}

function parseBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== 'repo' || typeof body.repo !== 'string') return null;
  return REPO_RE.test(body.repo.trim()) ? body.repo.trim() : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'Use POST.' }); return; }
  if (Number(req.headers['content-length'] || 0) > 1024) { res.status(413).json({ error: 'Body too large.' }); return; }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) { res.status(429).json({ error: 'Too many audits. Try again in a minute.' }); return; }
  const repo = parseBody(req.body);
  if (!repo) { res.status(400).json({ error: 'Send {"repo":"owner/repo"}.' }); return; }
  try {
    const { findings, meta } = await auditRepo(repo);
    res.status(200).json({ text: toChatText(findings, meta), count: findings.length, findings: sortFindings(findings).slice(0, 50) });
  } catch (err) {
    res.status(422).json({ error: String(err.message).slice(0, 200) });
  }
};
module.exports.parseBody = parseBody;
module.exports.limited = limited;
