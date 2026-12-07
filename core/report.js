'use strict';

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };

function sortFindings(findings) {
  return [...findings].sort((a, b) => {
    const s = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (s !== 0) return s;
    return a.file.localeCompare(b.file) || a.line - b.line;
  });
}

/** Compact text summary, used by both the Discord and Slack replies. */
function toChatText(findings, meta) {
  const sorted = sortFindings(findings);
  const lines = [];
  lines.push(`Warden audit of ${meta.target} — checked ${meta.fileCount} files.`);
  if (!sorted.length) {
    lines.push('No findings from the heuristic checks. Not a certified audit, but nothing obvious turned up.');
    return lines.join('\n');
  }
  const counts = sorted.reduce((acc, f) => { acc[f.severity] = (acc[f.severity] || 0) + 1; return acc; }, {});
  lines.push(`${sorted.length} finding(s): ${counts.high || 0} high, ${counts.medium || 0} medium, ${counts.low || 0} low.`);
  lines.push('');
  const MAX_SHOWN = 8;
  for (const f of sorted.slice(0, MAX_SHOWN)) {
    lines.push(`• [${f.severity.toUpperCase()}] ${f.check} — \`${f.file}:${f.line}\``);
    lines.push(`  ${f.detail}`);
  }
  if (sorted.length > MAX_SHOWN) {
    lines.push(`…and ${sorted.length - MAX_SHOWN} more. Run \`npx warden .\` locally for the full report.`);
  }
  return lines.join('\n');
}

module.exports = { sortFindings, toChatText };
