(() => {
  const section = document.getElementById('stage');
  const canvas = document.getElementById('gl');
  if (!section || !canvas || !window.THREE) return;
  const THREE = window.THREE;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const labelsEl = document.getElementById('labels');
  const leaders = document.getElementById('leaders');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const W = 4.8, D = 2.0, T = 0.3;

  const FILES = [
    { name: 'src/config.js', check: 'secrets-in-frontend-code', desc: 'API keys and tokens in code that ships to the browser.', at: 'src/config.js:2', hit: 1,
      code: ['const API_URL = "/api";', 'const API_KEY = "sk-xxxxxxxx";', 'export { API_URL, API_KEY };'] },
    { name: 'src/db.js', check: 'data-access-without-rules', desc: 'A database client used from the frontend with no row-level rules.', at: 'src/db.js:2', hit: 1,
      code: ['const db = createClient(URL, KEY);', 'const rows = await db.from("orders")', '  .select("*");'] },
    { name: 'server/upload.js', check: 'unlimited-uploads', desc: 'Upload handler with no size cap or type allowlist on the server.', at: 'server/upload.js:2', hit: 1,
      code: ['app.post("/upload",', '  upload.any(),', '  (req, res) => save(req.files));'] },
    { name: 'src/app.js', check: 'paid-features-unchecked-on-server', desc: 'A pro feature gated only by a browser flag anyone can flip.', at: 'src/app.js:1', hit: 0,
      code: ['if (localStorage.getItem("pro")) {', '  unlockExport();', '}'] },
    { name: 'api/chat.js', check: 'uncapped-ai-endpoint', desc: 'A paid AI route with no auth and no rate limit in front.', at: 'api/chat.js:2', hit: 1,
      code: ['export default async (req, res) => {', '  const out = await llm.create(req.body);', '  res.json(out);', '};'] }
  ];

  function texture(file) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 427;
    const g = c.getContext('2d');
    g.fillStyle = '#131314'; g.fillRect(0, 0, 1024, 427);
    g.fillStyle = '#232326'; g.fillRect(0, 0, 1024, 60);
    g.font = '700 26px "JetBrains Mono", monospace';
    g.fillStyle = '#ffd400'; g.fillText(file.name, 32, 40);
    g.font = '400 28px "JetBrains Mono", monospace';
    file.code.forEach((line, i) => {
      const y = 120 + i * 62;
      if (i === file.hit) {
        g.fillStyle = 'rgba(255,212,0,0.08)'; g.fillRect(0, y - 38, 1024, 54);
        g.strokeStyle = 'rgba(255,212,0,0.55)'; g.setLineDash([10, 8]); g.lineWidth = 2;
        g.strokeRect(8, y - 36, 1008, 50); g.setLineDash([]);
      }
      g.fillStyle = '#6a6a6a'; g.fillText(String(i + 1), 32, y);
      g.fillStyle = i === file.hit ? '#7a6a20' : '#e8e8e8'; g.fillText(line, 96, y);
    });
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  function blockTexture(file) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#ffd400'; g.fillRect(0, 0, 1024, 64);
    g.font = '700 30px "JetBrains Mono", monospace';
    g.fillStyle = '#0a0a0a'; g.fillText(file.code[file.hit], 78, 42);
    g.fillStyle = 'rgba(10,10,10,0.55)'; g.fillText(String(file.hit + 1), 28, 42);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8; t.encoding = THREE.sRGBEncoding;
    return t;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

  scene.fog = new THREE.Fog(0x0a0a0a, 17, 36);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x222226, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 1.25);
  sun.position.set(-5, 11, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 34 });
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 4;
  scene.add(sun);
  const rim = new THREE.PointLight(0xffd400, 1.3, 26);
  rim.position.set(7, 1.5, -4);
  scene.add(rim);

  const FLOOR = -3.3;
  const grid = new THREE.GridHelper(40, 40, 0x3a3a3a, 0x1c1c1c);
  grid.position.y = FLOOR;
  scene.add(grid);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR + 0.01; floor.receiveShadow = true;
  scene.add(floor);

  const ring = new THREE.Mesh(new THREE.RingGeometry(3.9, 3.95, 96), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = FLOOR + 0.02;
  scene.add(ring);

  const group = new THREE.Group();
  scene.add(group);

  const shape = new THREE.Shape();
  const r = 0.14, hw = W / 2, hd = D / 2;
  shape.moveTo(-hw + r, -hd); shape.lineTo(hw - r, -hd); shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r); shape.quadraticCurveTo(hw, hd, hw - r, hd); shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r); shape.lineTo(-hw, -hd + r); shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 10 });
  bodyGeo.rotateX(-Math.PI / 2);
  bodyGeo.center();
  bodyGeo.computeBoundingBox();
  const topY = bodyGeo.boundingBox.max.y;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.42, metalness: 0.6 });
  const planeGeo = new THREE.PlaneGeometry(W - 0.12, D - 0.12);
  planeGeo.rotateX(-Math.PI / 2);

  const slabs = FILES.map((f) => {
    const m = new THREE.Mesh(bodyGeo, bodyMat);
    m.castShadow = true; m.receiveShadow = true;
    const t = texture(f);
    const top = new THREE.Mesh(planeGeo, new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.6 }));
    top.position.y = topY + 0.003; top.receiveShadow = true;
    m.add(top);
    const bt = blockTexture(f);
    const yel = new THREE.MeshStandardMaterial({ color: 0xffd400, roughness: 0.35, metalness: 0.2, emissive: 0x6b5600 });
    const bw = W - 0.3, bd = 0.24;
    const face = new THREE.MeshLambertMaterial({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.7 });
    const block = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.1, bd), [yel, yel, face, yel, yel, yel]);
    const ypx = 120 + f.hit * 62 - 11;
    block.userData.z = (ypx / 427 - 0.5) * (D - 0.12);
    block.castShadow = true;
    block.position.z = block.userData.z;
    m.add(block);
    m.userData.block = block;
    return (group.add(m), m);
  });

  const guideGeo = new THREE.BufferGeometry();
  guideGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(5 * 2 * 3), 3));
  const guides = new THREE.LineSegments(guideGeo, new THREE.LineDashedMaterial({ color: 0xffd400, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0 }));
  guides.frustumCulled = false;
  group.add(guides);
  const CORNERS = [[-W / 2 + 0.1, -D / 2 + 0.1], [W / 2 - 0.1, -D / 2 + 0.1], [W / 2 - 0.1, D / 2 - 0.1], [-W / 2 + 0.1, D / 2 - 0.1], [0, 0]];

  const labels = FILES.map((f) => {
    const el = document.createElement('div');
    el.className = 'label';
    const b = document.createElement('div'); b.textContent = f.check;
    const s = document.createElement('span'); s.textContent = f.at;
    const d = document.createElement('div'); d.className = 'd'; d.textContent = f.desc;
    el.append(b, s, d);
    labelsEl.append(el);
    const line = document.createElementNS(SVGNS, 'line');
    leaders.append(line);
    return { el, line };
  });

  const smooth = (t) => t * t * (3 - 2 * t);
  let p = 0, s = 0, w = 0, h = 0, visible = true;
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  const drag = { on: false, x: 0, yaw: 0, vel: 0 };
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  let hover = -1;
  const lift = [0, 0, 0, 0, 0];

  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 900 ? 58 : 42;
    camera.updateProjectionMatrix();
  }

  function scroll() {
    const r = section.getBoundingClientRect();
    s = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    p = still ? 1 : smooth(Math.min(1, (1 - Math.abs(s * 2 - 1)) * 2.2));
  }

  const v = new THREE.Vector3();
  function draw() {
    ptr.sx += (ptr.x - ptr.sx) * 0.06; ptr.sy += (ptr.y - ptr.sy) * 0.06;
    if (!drag.on) { drag.yaw += drag.vel; drag.vel *= 0.94; }
    ray.setFromCamera(ndc, camera);
    const hit = p > 0.15 ? ray.intersectObjects(slabs, true)[0] : null;
    hover = -1;
    if (hit) { let o = hit.object; while (o && slabs.indexOf(o) < 0) o = o.parent; hover = slabs.indexOf(o); }
    canvas.style.cursor = drag.on ? 'grabbing' : hover >= 0 ? 'pointer' : 'grab';
    lift.forEach((_, i) => { lift[i] += ((hover === i ? 0.28 : 0) - lift[i]) * 0.15; });
    labels.forEach((l, i) => l.el.classList.toggle('on', hover === i));
    const gap = T + 0.08 + p * 1.0;
    slabs.forEach((m, i) => {
      const k = i - 2;
      m.position.set(k * p * 0.32, k * gap + lift[i], -k * p * 0.9);
      m.rotation.y = k * p * 0.17;
      m.userData.block.position.y = topY + 0.055 + p * (0.55 + 0.08 * i);
    });
    const pos = guideGeo.attributes.position.array;
    const lo = slabs[0].position, hi = slabs[4].position;
    CORNERS.forEach((c, i) => {
      const o = i * 6;
      pos[o] = c[0] + lo.x; pos[o + 1] = lo.y + topY; pos[o + 2] = c[1] + lo.z;
      pos[o + 3] = c[0] + hi.x; pos[o + 4] = hi.y + topY; pos[o + 5] = c[1] + hi.z;
    });
    guideGeo.attributes.position.needsUpdate = true;
    guides.computeLineDistances();
    guides.material.opacity = Math.min(1, p * 1.4) * 0.55;

    group.rotation.y = -1.3 + s * 1.5 + ptr.sx * 0.2 + drag.yaw;
    group.rotation.x = ptr.sy * 0.05;
    group.position.x = w < 900 ? 0 : 0.5;
    camera.position.set(0, 5.6 + p * 2.6, 12.6 + (w < 900 ? 5 : 0));
    camera.lookAt(0, -0.6, 0);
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

  function loop() {
    if (visible) draw();
    requestAnimationFrame(loop);
  }

  addEventListener('scroll', scroll, { passive: true });
  addEventListener('resize', resize);
  if (!still) addEventListener('pointermove', (e) => { ptr.x = e.clientX / innerWidth - 0.5; ptr.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  if (!still) {
    canvas.addEventListener('pointerdown', (e) => { drag.on = true; drag.x = e.clientX; drag.vel = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      if (drag.on) { const dx = (e.clientX - drag.x) * 0.006; drag.yaw += dx; drag.vel = dx; drag.x = e.clientX; }
    });
    const end = () => { drag.on = false; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => { ndc.set(9, 9); });
  }
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(section);
  resize(); scroll();
  const ready = document.fonts && document.fonts.load
    ? Promise.all([document.fonts.load('700 26px "JetBrains Mono"'), document.fonts.load('400 28px "JetBrains Mono"')]) : Promise.resolve();
  ready.catch(() => {}).then(() => {
    slabs.forEach((m, i) => { const mat = m.children[0].material; mat.map.dispose(); const t = texture(FILES[i]); mat.map = t; mat.emissiveMap = t; mat.needsUpdate = true; const bm = m.userData.block.material[2]; bm.map.dispose(); const b = blockTexture(FILES[i]); bm.map = b; bm.emissiveMap = b; bm.needsUpdate = true; });
  });
  loop();
})();
