(() => {
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  addEventListener('pointermove', (e) => {
    root.style.setProperty('--mx', e.clientX + 'px');
    root.style.setProperty('--my', e.clientY + 'px');
  }, { passive: true });

  // Exploded view: 0 -> 1 -> 0 across the section so the stack breaks apart, holds, and reassembles.
  const section = document.getElementById('parts');
  const stack = document.getElementById('stack');
  const smooth = (t) => t * t * (3 - 2 * t);
  const explode = () => {
    const r = section.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    const p = smooth(Math.min(1, Math.max(0, 1 - Math.abs(s * 2 - 1)) * 2.2));
    stack.style.setProperty('--p', still ? 1 : p.toFixed(4));
  };
  addEventListener('scroll', explode, { passive: true });
  addEventListener('resize', explode);
  explode();

  // Typewriter, starts when the demo scrolls into view.
  const typed = document.getElementById('typed');
  const text = typed.dataset.text;
  let started = false;
  new IntersectionObserver((entries, io) => {
    if (!entries[0].isIntersecting || started) return;
    started = true; io.disconnect();
    if (still) { typed.textContent = text; return; }
    let i = 0;
    const tick = () => { typed.textContent = text.slice(0, ++i); if (i < text.length) setTimeout(tick, 16); };
    tick();
  }, { threshold: 0.5 }).observe(document.getElementById('chat'));

  // 3D tilt on cards and the chat window.
  if (!still) {
    document.querySelectorAll('.tilt').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const b = el.getBoundingClientRect();
        const x = (e.clientX - b.left) / b.width - 0.5;
        const y = (e.clientY - b.top) / b.height - 0.5;
        el.style.transform = `perspective(900px) rotateY(${x * 9}deg) rotateX(${-y * 9}deg) translateZ(6px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  // Drifting dust that is gently pushed away from the cursor.
  const cv = document.getElementById('dust');
  const ctx = cv.getContext('2d');
  let w, h, pts = [], mouse = { x: -999, y: -999 };
  const fit = () => {
    w = cv.width = innerWidth; h = cv.height = innerHeight;
    pts = Array.from({ length: Math.min(90, Math.floor(w * h / 18000)) }, () => ({
      x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, r: Math.random() * 1.6 + .4
    }));
  };
  addEventListener('resize', fit); fit();
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  const frame = () => {
    ctx.clearRect(0, 0, w, h);
    for (const p of pts) {
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
      if (d < 140) { p.vx += dx / d * .05; p.vy += dy / d * .05; }
      p.vx *= .985; p.vy *= .985;
      p.x = (p.x + p.vx + w) % w; p.y = (p.y + p.vy + h) % h;
      ctx.fillStyle = 'rgba(160,190,255,.55)';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
    }
    requestAnimationFrame(frame);
  };
  if (!still) frame();
})();
