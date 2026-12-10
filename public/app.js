(() => {
  const section = document.getElementById('checks');
  const stack = document.getElementById('stack');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ease = (t) => t * t * (3 - 2 * t);
  const update = () => {
    const r = section.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    const p = ease(Math.min(1, (1 - Math.abs(s * 2 - 1)) * 2.2));
    stack.style.setProperty('--p', still ? 1 : p.toFixed(4));
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
})();
