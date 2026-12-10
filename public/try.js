(() => {
  const form = document.getElementById('form');
  const input = document.getElementById('repo');
  const go = document.getElementById('go');
  const status = document.getElementById('status');
  const result = document.getElementById('result');
  const found = document.getElementById('found');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    go.disabled = true;
    result.hidden = true;
    found.replaceChildren();
    status.textContent = 'Reading the repository and running the checks...';
    try {
      const r = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo: input.value.trim() })
      });
      const data = await r.json();
      if (!r.ok) { status.textContent = data.error || 'The audit failed.'; return; }
      status.textContent = '';
      result.textContent = data.text;
      result.hidden = false;
      for (const f of data.findings) {
        const li = document.createElement('li');
        const a = document.createElement('b');
        a.textContent = f.severity.toUpperCase();
        const b = document.createElement('span');
        b.textContent = f.check;
        const c = document.createElement('code');
        c.textContent = f.file + ':' + f.line;
        li.append(a, b, c);
        found.append(li);
      }
    } catch {
      status.textContent = 'Could not reach the audit service.';
    } finally {
      go.disabled = false;
    }
  });
})();
