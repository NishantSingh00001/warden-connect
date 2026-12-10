(() => {
  const section = document.getElementById('stage');
  const canvas = document.getElementById('gl');
  if (!section || !canvas || !window.THREE) return;
  const THREE = window.THREE;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const labelsEl = document.getElementById('labels');
  const leaders = document.getElementById('leaders');
  const SVGNS = 'http://www.w3.org/2000/svg';

  const FILES = [
    { name: 'src/config.js', check: 'secrets-in-frontend-code', at: 'src/config.js:2', hit: 1,
      code: ['const API_URL = "/api";', 'const API_KEY = "sk-xxxxxxxx";', 'export { API_URL, API_KEY };'] },
    { name: 'src/db.js', check: 'data-access-without-rules', at: 'src/db.js:2', hit: 1,
      code: ['const db = createClient(URL, KEY);', 'const rows = await db.from("orders")', '  .select("*");'] },
    { name: 'server/upload.js', check: 'unlimited-uploads', at: 'server/upload.js:2', hit: 1,
      code: ['app.post("/upload",', '  upload.any(),', '  (req, res) => save(req.files));'] },
    { name: 'src/app.js', check: 'paid-features-unchecked-on-server', at: 'src/app.js:1', hit: 0,
      code: ['if (localStorage.getItem("pro")) {', '  unlockExport();', '}'] },
    { name: 'api/chat.js', check: 'uncapped-ai-endpoint', at: 'api/chat.js:2', hit: 1,
      code: ['export default async (req, res) => {', '  const out = await llm.create(req.body);', '  res.json(out);', '};'] }
  ];

  function texture(file) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 427;
    const g = c.getContext('2d');
    g.fillStyle = '#111'; g.fillRect(0, 0, 1024, 427);
    g.fillStyle = '#1c1c1c'; g.fillRect(0, 0, 1024, 60);
    g.font = '700 26px "JetBrains Mono", monospace';
    g.fillStyle = '#ffd400'; g.fillText(file.name, 32, 40);
    g.font = '400 28px "JetBrains Mono", monospace';
    file.code.forEach((line, i) => {
      const y = 120 + i * 62;
      if (i === file.hit) { g.fillStyle = 'rgba(255,212,0,0.22)'; g.fillRect(0, y - 38, 1024, 54); }
      g.fillStyle = '#6a6a6a'; g.fillText(String(i + 1), 32, y);
      g.fillStyle = i === file.hit ? '#ffd400' : '#e4e4e4'; g.fillText(line, 96, y);
    });
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    return t;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const group = new THREE.Group();
  scene.add(group);

  const side = new THREE.MeshBasicMaterial({ color: 0x1d1d1d });
  const slabs = FILES.map((f) => {
    const top = new THREE.MeshBasicMaterial({ map: texture(f) });
    const m = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 2.0), [side, side, top, side, side, side]);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0xffd400 }));
    m.add(edges);
    group.add(m);
    return m;
  });

  const labels = FILES.map((f) => {
    const el = document.createElement('div');
    el.className = 'label';
    const b = document.createElement('div'); b.textContent = f.check;
    const s = document.createElement('span'); s.textContent = f.at;
    el.append(b, s);
    labelsEl.append(el);
    const line = document.createElementNS(SVGNS, 'line');
    leaders.append(line);
    return { el, line };
  });

  const smooth = (t) => t * t * (3 - 2 * t);
  let p = 0, w = 0, h = 0, visible = true;

  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 900 ? 46 : 30;
    camera.updateProjectionMatrix();
  }

  function progress() {
    const r = section.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    return still ? 1 : smooth(Math.min(1, (1 - Math.abs(s * 2 - 1)) * 2.2));
  }

  const v = new THREE.Vector3();
  function draw() {
    p = progress();
    const gap = 0.16 + p * 0.8;
    slabs.forEach((m, i) => { m.position.set(0, (i - 2) * gap, -(i - 2) * p * 1.05); });
    group.rotation.y = -0.62 + p * 0.3;
    group.position.x = w < 900 ? 0 : 0.5;
    camera.position.set(0, 9.2, 12.4 + (w < 900 ? 5 : 0));
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    group.updateMatrixWorld(true);
    labels.forEach((l, i) => {
      v.set(2.4, 0, 0).applyMatrix4(slabs[i].matrixWorld).project(camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const o = Math.max(0, Math.min(1, p * 1.6 - 0.35 - i * 0.04));
      l.line.setAttribute('x1', x); l.line.setAttribute('y1', y);
      l.line.setAttribute('x2', x + 70 * o); l.line.setAttribute('y2', y);
      l.line.style.opacity = o;
      l.el.style.left = (x + 76) + 'px'; l.el.style.top = y + 'px'; l.el.style.opacity = o;
    });
  }

  addEventListener('scroll', () => { if (visible) draw(); }, { passive: true });
  addEventListener('resize', () => { resize(); draw(); });
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(section);
  const start = () => { resize(); draw(); };
  (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 26px "JetBrains Mono"'), document.fonts.load('400 30px "JetBrains Mono"')]) : Promise.resolve()).then(() => {
    slabs.forEach((m, i) => { m.material[2].map.dispose(); m.material[2].map = texture(FILES[i]); m.material[2].needsUpdate = true; });
    start();
  }).catch(start);
  start();
})();
