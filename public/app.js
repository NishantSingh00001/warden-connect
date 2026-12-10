(() => {
  const section = document.getElementById('stage');
  const canvas = document.getElementById('gl');
  if (!section || !canvas || !window.THREE) return;
  const THREE = window.THREE;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const labelsEl = document.getElementById('labels');
  const leaders = document.getElementById('leaders');
  const SVGNS = 'http://www.w3.org/2000/svg';

  const INFO = [
    { check: 'secrets-in-frontend-code', at: 'src/config.js:2', desc: 'API keys and tokens in code that ships to the browser.' },
    { check: 'data-access-without-rules', at: 'src/db.js:2', desc: 'A database client used from the frontend with no row-level rules.' },
    { check: 'unlimited-uploads', at: 'server/upload.js:2', desc: 'Upload handler with no size cap or type allowlist on the server.' },
    { check: 'paid-features-unchecked-on-server', at: 'src/app.js:1', desc: 'A pro feature gated only by a browser flag anyone can flip.' },
    { check: 'uncapped-ai-endpoint', at: 'api/chat.js:2', desc: 'A paid AI route with no auth and no rate limit in front.' }
  ];
  const HEIGHT = [0.74, 0.82, 1.2, 0.82, 1.1];
  const EXTRA = 0.62;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

  // Studio environment: soft boxes reflected by the metal parts.
  (function env() {
    const sc = new THREE.Scene();
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0b0b0c, side: THREE.BackSide })));
    const panel = (w, h, pos, col, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); m.lookAt(0, 0, 0); sc.add(m);
    };
    panel(18, 10, [0, 20, 6], 0xffffff, 5);
    panel(4, 22, [-22, 2, 6], 0xffffff, 3);
    panel(4, 22, [22, 2, -6], 0xffd400, 3.5);
    panel(14, 3, [0, -6, 22], 0xffffff, 1.5);
    panel(20, 6, [0, 6, -24], 0xffffff, 1.2);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(sc, 0.02).texture;
    pm.dispose();
  })();

  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(-6, 12, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 34 });
  key.shadow.bias = -0.0005; key.shadow.radius = 5;
  scene.add(key);

  const graphite = new THREE.MeshStandardMaterial({ color: 0x25252a, metalness: 0.9, roughness: 0.34 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc4c7cd, metalness: 1, roughness: 0.22 });
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, metalness: 0.3, roughness: 0.6 });
  const accents = INFO.map(() => new THREE.MeshStandardMaterial({ color: 0xffd400, emissive: 0xffa800, emissiveIntensity: 0.55, metalness: 0.1, roughness: 0.38 }));

  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  };
  const cyl = (rt, rb, h, seg = 72) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const tor = (R, r) => new THREE.TorusGeometry(R, r, 20, 110).rotateX(Math.PI / 2);

  const builders = [
    function vault(g, a) {
      mesh(cyl(1.35, 1.4, 0.14), black, 0, -0.31, 0, g);
      mesh(cyl(1.55, 1.55, 0.5), graphite, 0, 0, 0, g);
      mesh(tor(1.5, 0.07), steel, 0, 0.25, 0, g);
      mesh(cyl(1.2, 1.2, 0.06), steel, 0, 0.27, 0, g);
      mesh(cyl(0.34, 0.34, 0.1, 48), a, 0, 0.32, 0, g);
      mesh(new THREE.BoxGeometry(0.1, 0.06, 0.38), black, 0, 0.38, 0, g);
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * Math.PI * 2;
        mesh(cyl(0.085, 0.085, 0.12, 6), steel, Math.cos(t) * 1.36, 0.3, Math.sin(t) * 1.36, g);
      }
    },
    function database(g, a) {
      [-0.3, 0, 0.3].forEach((y) => {
        mesh(cyl(1.35, 1.35, 0.22), graphite, 0, y, 0, g);
        mesh(tor(1.35, 0.045), steel, 0, y + 0.11, 0, g);
      });
      [-0.15, 0.15].forEach((y) => mesh(tor(1.36, 0.05), a, 0, y, 0, g));
    },
    function funnel(g, a) {
      const pts = [[1.5, 0.52], [0.52, -0.42], [0.52, -0.62], [0.42, -0.62], [0.42, -0.4], [1.42, 0.52]].map((p) => new THREE.Vector2(p[0], p[1]));
      const m = mesh(new THREE.LatheGeometry(pts, 96), new THREE.MeshStandardMaterial({ color: 0x9fa3aa, metalness: 1, roughness: 0.3, side: THREE.DoubleSide }), 0, 0, 0, g);
      mesh(tor(1.46, 0.055), steel, 0, 0.52, 0, g);
      const f = mesh(new THREE.BoxGeometry(0.95, 0.05, 1.1), a, 0.1, 0.42, 0, g);
      f.rotation.set(0.15, 0.4, 0.28);
      return m;
    },
    function gate(g, a) {
      mesh(tor(1.2, 0.22), graphite, 0, 0, 0, g);
      mesh(cyl(0.34, 0.34, 0.42, 48), steel, 0, 0, 0, g);
      for (let i = 0; i < 3; i++) {
        const arm = new THREE.Group(); arm.rotation.y = (i / 3) * Math.PI * 2; g.add(arm);
        mesh(new THREE.BoxGeometry(0.85, 0.14, 0.14), steel, 0.62, 0, 0, arm);
      }
      mesh(new THREE.BoxGeometry(0.07, 0.86, 0.62), a, 1.2, 0, 0, g);
    },
    function turbine(g, a) {
      mesh(cyl(1.45, 1.45, 0.18), graphite, 0, -0.2, 0, g);
      mesh(tor(1.45, 0.075), steel, 0, -0.2, 0, g);
      mesh(new THREE.SphereGeometry(0.72, 56, 28, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, -0.1, 0, g);
      for (let i = 0; i < 14; i++) {
        const t = (i / 14) * Math.PI * 2;
        const fin = new THREE.Group(); fin.position.set(Math.cos(t) * 1.06, -0.08, Math.sin(t) * 1.06); fin.rotation.y = -t; g.add(fin);
        const b = mesh(new THREE.BoxGeometry(0.62, 0.04, 0.3), graphite, 0, 0, 0, fin); b.rotation.x = 0.5;
      }
      mesh(new THREE.SphereGeometry(0.24, 40, 24), a, 0, 0.68, 0, g);
    }
  ];

  const parts = builders.map((build, i) => {
    const g = new THREE.Group();
    build(g, accents[i]);
    return g;
  });
  const rest = [];
  parts.forEach((g, i) => {
    rest[i] = i === 0 ? HEIGHT[0] / 2 : rest[i - 1] + HEIGHT[i - 1] / 2 + HEIGHT[i] / 2 + 0.05;
  });
  const mid = (rest[4] + rest[0]) / 2;
  rest.forEach((_, i) => { rest[i] -= mid; });

  const group = new THREE.Group();
  parts.forEach((g) => group.add(g));
  scene.add(group);

  // Turntable
  const FLOOR = -4.5;
  const disc = mesh(cyl(4.6, 4.7, 0.16, 128), graphite, 0, FLOOR, 0);
  scene.add(disc);
  scene.add(mesh(tor(4.62, 0.035), accents[0], 0, FLOOR + 0.09, 0));
  const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }));
  shadowCatcher.position.y = FLOOR + 0.095; shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  const labels = INFO.map((f) => {
    const el = document.createElement('div');
    el.className = 'label';
    const b = document.createElement('div'); b.textContent = f.check;
    const s = document.createElement('span'); s.textContent = f.at;
    const d = document.createElement('div'); d.className = 'd'; d.textContent = f.desc;
    el.append(b, s, d);
    labelsEl.append(el);
    const line = document.createElementNS(SVGNS, 'line');
    const dot = document.createElementNS(SVGNS, 'circle'); dot.setAttribute('r', 5);
    leaders.append(line, dot);
    return { el, line, dot };
  });

  const clamp = (v) => Math.min(1, Math.max(0, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const backOut = (t) => { const c = 1.1; const x = t - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
  let P = 0, S = 0, w = 0, h = 0, visible = true, hover = -1;
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  const drag = { on: false, x: 0, yaw: 0, vel: 0 };
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  const lift = [0, 0, 0, 0, 0];

  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 900 ? 52 : 38;
    camera.updateProjectionMatrix();
  }
  function scroll() {
    const r = section.getBoundingClientRect();
    S = clamp(-r.top / (r.height - innerHeight));
    P = still ? 1 : smooth(clamp((1 - Math.abs(S * 2 - 1)) * 2.4));
  }

  const v = new THREE.Vector3(), right = new THREE.Vector3();
  function draw(t) {
    if (!drag.on) { drag.yaw += drag.vel; drag.vel *= 0.94; }
    ptr.sx += (ptr.x - ptr.sx) * 0.05; ptr.sy += (ptr.y - ptr.sy) * 0.05;

    ray.setFromCamera(ndc, camera);
    const hit = P > 0.3 ? ray.intersectObjects(parts, true)[0] : null;
    hover = -1;
    if (hit) { let o = hit.object; while (o && parts.indexOf(o) < 0) o = o.parent; hover = parts.indexOf(o); }
    canvas.style.cursor = drag.on ? 'grabbing' : hover >= 0 ? 'pointer' : 'grab';

    parts.forEach((g, i) => {
      lift[i] += ((hover === i ? 0.3 : 0) - lift[i]) * 0.14;
      const e = backOut(clamp((P - (4 - i) * 0.07) / 0.72));
      const dir = i % 2 ? 1 : -1;
      const idle = still ? 0 : t * 0.00016 * dir * Math.min(1, e);
      g.position.y = rest[i] + (i - 2) * EXTRA * e * 1.05 + lift[i] + (still ? 0 : Math.sin(t * 0.0012 + i) * 0.05 * Math.min(1, e));
      g.rotation.y = dir * e * 0.55 + idle * 1000 * 0.35;
      g.rotation.z = Math.sin(i * 1.7) * 0.05 * e;
      g.userData.e = e;
      accents[i].emissiveIntensity += ((hover === i ? 1.6 : 0.55) - accents[i].emissiveIntensity) * 0.15;
    });

    group.rotation.y = -0.85 + S * 1.9 + ptr.sx * 0.25 + drag.yaw;
    group.rotation.x = ptr.sy * 0.05;
    group.position.x = w < 900 ? 0 : 1.25;
    const dist = (w < 900 ? 19 : 13.4) - P * 0.8;
    camera.position.set(0, 3.2 + P * 3.2, dist);
    camera.lookAt(0, -0.35, 0);
    renderer.render(scene, camera);

    camera.updateMatrixWorld();
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    group.updateMatrixWorld(true);
    labels.forEach((l, i) => {
      v.set(0, 0, 0).applyMatrix4(parts[i].matrixWorld).addScaledVector(right, 1.75).project(camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const o = clamp((parts[i].userData.e || 0) * 1.5 - 0.35);
      l.line.setAttribute('x1', x); l.line.setAttribute('y1', y);
      l.line.setAttribute('x2', x + 64 * o); l.line.setAttribute('y2', y);
      l.dot.setAttribute('cx', x); l.dot.setAttribute('cy', y);
      l.line.style.opacity = o; l.dot.style.opacity = o;
      l.el.classList.toggle('on', hover === i);
      l.el.style.left = (x + 74) + 'px'; l.el.style.top = y + 'px'; l.el.style.opacity = o;
    });
  }

  function loop(t) { if (visible) draw(t); requestAnimationFrame(loop); }

  addEventListener('scroll', scroll, { passive: true });
  addEventListener('resize', resize);
  if (!still) {
    addEventListener('pointermove', (e) => { ptr.x = e.clientX / innerWidth - 0.5; ptr.y = e.clientY / innerHeight - 0.5; }, { passive: true });
    canvas.addEventListener('pointerdown', (e) => { drag.on = true; drag.x = e.clientX; drag.vel = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      if (drag.on) { const dx = (e.clientX - drag.x) * 0.006; drag.yaw += dx; drag.vel = dx; drag.x = e.clientX; }
    });
    const end = () => { drag.on = false; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => ndc.set(9, 9));
  }
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(section);
  resize(); scroll(); requestAnimationFrame(loop);
})();
