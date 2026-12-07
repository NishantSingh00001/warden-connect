import { auditRepo } from './core/audit.mjs';
import { sortFindings } from './core/report.mjs';

const targetInput = document.getElementById('target');
const scanBtn = document.getElementById('scan');
const statusEl = document.getElementById('status');
const resultsEl = document.getElementById('results');

function setStatus(text, isError = false) {
  statusEl.hidden = !text;
  statusEl.textContent = text || '';
  statusEl.classList.toggle('error', isError);
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderFindings(findings, meta) {
  resultsEl.innerHTML = '';
  const sorted = sortFindings(findings);

  const summary = document.createElement('div');
  summary.className = 'summary';
  summary.textContent = sorted.length
    ? `${sorted.length} finding(s) in ${meta.target}`
    : `No findings in ${meta.target}`;
  resultsEl.appendChild(summary);

  for (const f of sorted) {
    const el = document.createElement('div');
    el.className = `finding ${f.severity}`;
    el.innerHTML = `
      <div class="meta">[${f.severity.toUpperCase()}] ${escapeHtml(f.check)}</div>
      <div class="file">${escapeHtml(f.file)}:${f.line}</div>
      <div class="detail">${escapeHtml(f.detail)}</div>
    `;
    resultsEl.appendChild(el);
  }

  const disclaimer = document.createElement('div');
  disclaimer.className = 'disclaimer';
  disclaimer.textContent = 'Heuristic pattern matches, not a certified audit. Checked ' + meta.fileCount + ' files.';
  resultsEl.appendChild(disclaimer);
}

async function detectRepoFromActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return '';
    const m = tab.url.match(/github\.com\/([^/]+)\/([^/#?]+)/i);
    return m ? `${m[1]}/${m[2].replace(/\.git$/, '')}` : '';
  } catch {
    return '';
  }
}

async function runScan() {
  const target = targetInput.value.trim();
  if (!target) {
    setStatus('Enter a repo as owner/repo.', true);
    return;
  }

  scanBtn.disabled = true;
  resultsEl.innerHTML = '';
  setStatus('Fetching file list…');

  try {
    const { findings, meta } = await auditRepo(target, (done, total) => {
      setStatus(`Scanning… ${done}/${total} files`);
    });
    setStatus('');
    renderFindings(findings, meta);
  } catch (err) {
    setStatus(err.message || String(err), true);
  } finally {
    scanBtn.disabled = false;
  }
}

scanBtn.addEventListener('click', runScan);
targetInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') runScan(); });

detectRepoFromActiveTab().then((repo) => { if (repo) targetInput.value = repo; });
