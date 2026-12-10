(() => {
  const THREE = window.THREE;
  if (!THREE) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SVGNS = 'http://www.w3.org/2000/svg';

  const INFO = [
    { check: 'secrets-in-frontend-code', at: 'src/config.js:2', desc: 'API keys and tokens in code that ships to the browser.' },
    { check: 'data-access-without-rules', at: 'src/db.js:2', desc: 'A database client used from the frontend with no row-level rules.' },
    { check: 'unlimited-uploads', at: 'server/upload.js:2', desc: 'Upload handler with no size cap or type allowlist on the server.' },
    { check: 'paid-features-unchecked-on-server', at: 'src/app.js:1', desc: 'A pro feature gated only by a browser flag anyone can flip.' },
    { check: 'uncapped-ai-endpoint', at: 'api/chat.js:2', desc: 'A paid AI route with no auth and no rate limit in front.' }
  ];
  const HEIGHT = [0.84, 0.92, 1.25, 0.84, 1.45];
  const EXTRA = 0.7;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const range = (v, a, b) => clamp((v - a) / (b - a));
  const smooth = (t) => t * t * (3 - 2 * t);
  const backOut = (t) => { const c = 1.05, x = t - 1; return 1 + (c + 1) * x * x * x + c * x * x; };

  function start(canvas, hero) {
    const section = hero ? canvas : document.getElementById('stage');
    const labelsEl = document.getElementById('labels');
    const leaders = document.getElementById('leaders');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    let pr = Math.min(devicePixelRatio, 1.5);
    renderer.setPixelRatio(pr);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

    (function env() {
      const sc = new THREE.Scene();
      sc.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12), new THREE.MeshBasicMaterial({ color: 0x0b0b0c, side: THREE.BackSide })));
      const panel = (w, h, pos, col, k) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
        m.position.set(pos[0], pos[1], pos[2]); m.lookAt(0, 0, 0); sc.add(m);
      };
      panel(18, 10, [0, 20, 6], 0xffffff, 5.5);
      panel(4, 22, [-22, 2, 6], 0xffffff, 3.2);
      panel(4, 22, [22, 2, -6], 0xffd400, 4);
      panel(14, 3, [0, -6, 22], 0xffffff, 1.6);
      panel(20, 6, [0, 6, -24], 0xffffff, 1.4);
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(sc, 0.02).texture;
      pm.dispose();
    })();

    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(-6, 12, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 2, far: 30 });
    key.shadow.bias = -0.0006;
    scene.add(key);

    const M = (c, m, r, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: c, metalness: m, roughness: r }, extra));
    const graphite = M(0x26262b, 0.9, 0.34);
    const steel = M(0xc9ccd2, 1, 0.24);
    const dark = M(0x6d7077, 1, 0.3);
    const black = M(0x0b0b0c, 0.3, 0.55);
    const glass = M(0x14171c, 0.3, 0.06, { transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const DULL = new THREE.Color(0x4b4630), BRIGHT = new THREE.Color(0xffd400);
    const accents = INFO.map(() => M(0xffd400, 0.1, 0.36, { emissive: 0xffa800, emissiveIntensity: 0.05 }));

    const v2 = (a) => a.map((p) => new THREE.Vector2(p[0], p[1]));
    const lathe = (profile, seg = 64) => new THREE.LatheGeometry(v2(profile), seg);
    const cyl = (rt, rb, h, seg = 48) => new THREE.CylinderGeometry(rt, rb, h, seg);
    const tor = (R, r, arc = Math.PI * 2, seg = 80) => new THREE.TorusGeometry(R, r, 14, seg, arc).rotateX(Math.PI / 2);
    function gear(teeth, ro, ri, thick) {
      const s = new THREE.Shape(), step = (Math.PI * 2) / teeth;
      const pt = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
      for (let i = 0; i < teeth; i++) {
        const a = i * step;
        [[a, ri], [a + step * 0.12, ro], [a + step * 0.42, ro], [a + step * 0.54, ri]].forEach((q, j) => {
          const p = pt(q[0], q[1]);
          if (i === 0 && j === 0) s.moveTo(p[0], p[1]); else s.lineTo(p[0], p[1]);
        });
      }
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 });
      g.rotateX(-Math.PI / 2); g.center();
      return g;
    }
    const mesh = (geo, mat, x, y, z, parent, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0); m.castShadow = shadow; m.receiveShadow = true;
      if (parent) parent.add(m);
      return m;
    };

    function canvasTex(w, h, draw) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.encoding = THREE.sRGBEncoding;
      return t;
    }
    const ringText = (txt) => canvasTex(1024, 1024, (g) => {
      g.translate(512, 512);
      g.fillStyle = 'rgba(235,236,240,0.9)'; g.font = '700 44px "JetBrains Mono", monospace'; g.textAlign = 'center';
      const n = txt.length;
      for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * Math.PI * 2); g.fillText(txt[i], 0, -430); g.restore(); }
      g.strokeStyle = 'rgba(235,236,240,0.6)'; g.lineWidth = 3;
      for (let i = 0; i < 72; i++) { g.save(); g.rotate((i / 72) * Math.PI * 2); g.beginPath(); g.moveTo(0, -330); g.lineTo(0, i % 6 ? -350 : -372); g.stroke(); g.restore(); }
    });
    const meshTex = canvasTex(512, 512, (g) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#000';
      for (let y = 0; y < 22; y++) for (let x = 0; x < 22; x++) { g.beginPath(); g.arc(x * 24 + (y % 2 ? 12 : 0) + 6, y * 22 + 8, 7, 0, 6.3); g.fill(); }
    });
    meshTex.encoding = THREE.LinearEncoding;
    const docTex = canvasTex(256, 330, (g, w, h) => {
      g.fillStyle = '#ffd400'; g.fillRect(0, 0, w, h); g.fillStyle = '#0a0a0a';
      g.font = '700 22px "JetBrains Mono", monospace'; g.fillText('upload.bin', 22, 44);
      for (let i = 0; i < 9; i++) g.fillRect(22, 76 + i * 28, i % 3 === 2 ? 120 : 210, 10);
    });
    const ticketTex = canvasTex(256, 360, (g, w, h) => {
      g.fillStyle = '#ffd400'; g.fillRect(0, 0, w, h); g.fillStyle = '#0a0a0a';
      g.font = '800 40px sans-serif'; g.fillText('PRO', 24, 62);
      g.font = '500 18px "JetBrains Mono", monospace'; g.fillText('localStorage.pro', 24, 96);
      for (let i = 0; i < 38; i++) g.fillRect(24 + i * 5.6, 230, i % 3 ? 2 : 4, 90);
      g.fillRect(0, 150, w, 3);
    });
    docTex.wrapS = docTex.wrapT = THREE.ClampToEdgeWrapping;

    const parts = [], pieces = [];
    const newPart = () => { const g = new THREE.Group(); g.userData.pieces = []; parts.push(g); return g; };
    const piece = (part, pos, ex, o) => {
      o = o || {};
      const g = new THREE.Group(); g.position.set(pos[0], pos[1], pos[2]); g.rotation.y = o.ry || 0;
      g.userData = { base: g.position.clone(), ry: g.rotation.y, ex: new THREE.Vector3(ex[0], ex[1], ex[2]), spin: o.spin || 0, tilt: o.tilt || 0, delay: o.delay || 0 };
      part.add(g); part.userData.pieces.push(g);
      return g;
    };
    const hex = (parent, x, y, z) => { mesh(cyl(0.09, 0.09, 0.08, 6), steel, 0, 0.04, 0, parent, false); mesh(cyl(0.13, 0.13, 0.02, 20), dark, 0, 0.0, 0, parent, false); };

    // 0 secrets: vault
    (function () {
      const p = newPart(), a = accents[0];
      const foot = piece(p, [0, -0.33, 0], [0, -0.55, 0], { delay: 0.1 });
      mesh(new THREE.LatheGeometry(v2([[0, -0.07], [1.3, -0.07], [1.4, -0.03], [1.4, 0.05], [0, 0.05]]), 64), black, 0, 0, 0, foot).material.side = THREE.DoubleSide;
      mesh(new THREE.LatheGeometry(v2([[0, -0.25], [1.5, -0.25], [1.58, -0.18], [1.58, 0.12], [1.5, 0.2], [1.4, 0.22], [1.4, 0.25], [0, 0.25]]), 72), graphite, 0, 0, 0, p).material.side = THREE.DoubleSide;
      [-0.06, 0.04].forEach((y) => mesh(tor(1.585, 0.018), black, 0, y, 0, p, false));
      const lid = piece(p, [0, 0.27, 0], [0, 0.5, 0], { spin: 0.7 });
      mesh(gear(48, 1.44, 1.36, 0.07), steel, 0, 0.02, 0, lid);
      mesh(new THREE.LatheGeometry(v2([[0, 0], [1.28, 0], [1.28, 0.025], [1.12, 0.045], [1.12, 0.065], [0, 0.085]]), 72), dark, 0, 0, 0, lid).material.side = THREE.DoubleSide;
      const dec = mesh(new THREE.CircleGeometry(1.26, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringText('KEYS / TOKENS / FRONTEND / SECRETS / '), transparent: true, depthWrite: false }), 0, 0.092, 0, lid, false);
      dec.rotation.y = 0.2;
      const key = piece(p, [0, 0.37, 0], [0, 1.05, 0], { spin: 1.5, delay: 0.05 });
      mesh(new THREE.LatheGeometry(v2([[0.46, 0], [0.48, 0.02], [0.48, 0.06], [0.4, 0.1], [0, 0.1]]), 48), steel, 0, 0, 0, key).material.side = THREE.DoubleSide;
      mesh(cyl(0.32, 0.34, 0.13), a, 0, 0.11, 0, key);
      mesh(new THREE.BoxGeometry(0.09, 0.05, 0.4), black, 0, 0.18, 0, key, false);
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * Math.PI * 2 + 0.2;
        const b = piece(p, [Math.cos(t) * 1.47, 0.22, Math.sin(t) * 1.47], [Math.cos(t) * 0.5, 0.75 + (i % 2) * 0.12, Math.sin(t) * 0.5], { spin: 3, delay: 0.12 + i * 0.015 });
        hex(b);
      }
    })();

    // 1 data access: glass database discs
    (function () {
      const p = newPart(), a = accents[1];
      mesh(cyl(0.13, 0.13, 1.35, 20), steel, 0, 0, 0, p);
      mesh(new THREE.SphereGeometry(0.17, 20, 12), dark, 0, 0.68, 0, p);
      [-1, 0, 1].forEach((k) => {
        const d = piece(p, [0, k * 0.3, 0], [0, k * 0.55, 0], { spin: k * 0.35 });
        mesh(cyl(1.32, 1.32, 0.2, 56), glass, 0, 0, 0, d, false);
        mesh(tor(1.32, 0.045), steel, 0, 0.1, 0, d); mesh(tor(1.32, 0.045), steel, 0, -0.1, 0, d);
        mesh(tor(0.96, 0.034), a, 0, 0, 0, d, false);
        for (let i = 0; i < 14; i++) { const t = (i / 14) * Math.PI * 2; mesh(cyl(0.025, 0.025, 0.14, 8), dark, Math.cos(t) * 1.18, 0, Math.sin(t) * 1.18, d, false); }
      });
    })();

    // 2 uploads: funnel
    (function () {
      const p = newPart(), a = accents[2];
      mesh(new THREE.LatheGeometry(v2([[1.5, 0.52], [1.52, 0.5], [0.55, -0.4], [0.55, -0.62], [0.45, -0.62], [0.45, -0.4], [1.42, 0.5], [1.42, 0.52]]), 72), M(0xa6aab1, 1, 0.28, { side: THREE.DoubleSide }), 0, 0, 0, p);
      mesh(tor(1.47, 0.05), steel, 0, 0.52, 0, p);
      [[1.2, 0.27], [0.95, 0.02], [0.72, -0.22]].forEach((q) => mesh(tor(q[0], 0.022), black, 0, q[1], 0, p, false));
      const f = piece(p, [0, 0.11, 0], [0, 0.4, 0], { spin: 0.6, delay: 0.05 });
      mesh(new THREE.CircleGeometry(1.02, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8c9097, metalness: 1, roughness: 0.35, alphaMap: meshTex, alphaTest: 0.5, side: THREE.DoubleSide }), 0, 0, 0, f, false);
      mesh(tor(1.02, 0.03), steel, 0, 0, 0, f, false);
      const doc = piece(p, [0, 0.52, 0], [0, 1.0, 0], { spin: 0.5, tilt: 0.3, delay: 0.1 });
      const sh = new THREE.Shape(); const W = 0.8, H = 1.05, C = 0.22;
      sh.moveTo(0, 0); sh.lineTo(W, 0); sh.lineTo(W, H - C); sh.lineTo(W - C, H); sh.lineTo(0, H); sh.closePath();
      const dg = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false });
      dg.translate(-W / 2, -H / 2, 0);
      const docT = docTex.clone(); docT.needsUpdate = true; docT.repeat.set(1 / W, 1 / H); docT.offset.set(0.5 + 0, 0.5);
      docT.repeat.set(1 / W, 1 / H); docT.offset.set(0.5, 0.5);
      const docM = new THREE.MeshStandardMaterial({ map: docT, emissive: 0xffa800, emissiveIntensity: 0.05, roughness: 0.5, metalness: 0.05 });
      const d = mesh(dg, [docM, a], 0, 0, 0, doc);
      d.rotation.set(-1.35, 0.4, 0);
      p.userData.docMat = docM;
    })();

    // 3 paid features: turnstile
    (function () {
      const p = newPart(), a = accents[3];
      for (let i = 0; i < 8; i++) { const m = mesh(tor(1.2, 0.21, (Math.PI * 2 / 8) * 0.8, 20), graphite, 0, 0, 0, p); m.rotation.y = i * (Math.PI * 2 / 8); }
      mesh(tor(1.2, 0.07, Math.PI * 2, 96), steel, 0, 0.14, 0, p, false);
      mesh(new THREE.BoxGeometry(0.26, 0.3, 0.84), black, 1.2, 0, 0, p);
      const hub = piece(p, [0, 0, 0], [0, 0.65, 0], { spin: 1.3 });
      mesh(gear(10, 0.44, 0.36, 0.34), steel, 0, 0, 0, hub);
      mesh(cyl(0.2, 0.2, 0.46, 32), dark, 0, 0, 0, hub);
      for (let i = 0; i < 3; i++) {
        const s = piece(p, [0, 0, 0], [0, 0.28 + i * 0.06, 0], { ry: (i / 3) * Math.PI * 2, spin: 0.4, delay: 0.08 });
        mesh(new THREE.BoxGeometry(0.76, 0.13, 0.13), steel, 0.66, 0, 0, s);
        mesh(new THREE.SphereGeometry(0.1, 20, 12), a, 1.06, 0, 0, s, false);
      }
      const t = piece(p, [1.2, 0, 0], [0.95, 0.5, 0], { tilt: 0.45, delay: 0.1 });
      const faces = new THREE.MeshStandardMaterial({ map: ticketTex, emissive: 0xffa800, emissiveIntensity: 0.05, roughness: 0.45 });
      mesh(new THREE.BoxGeometry(0.07, 0.86, 0.62), [faces, faces, a, a, a, a], 0, 0, 0, t);
      p.userData.docMat = faces;
    })();

    // 4 AI endpoint: turbine
    (function () {
      const p = newPart(), a = accents[4];
      mesh(new THREE.LatheGeometry(v2([[1.52, -0.14], [1.52, 0.14], [1.4, 0.14], [1.4, -0.14]]), 72), graphite, 0, -0.2, 0, p).material.side = THREE.DoubleSide;
      mesh(tor(1.52, 0.04), steel, 0, -0.06, 0, p); mesh(tor(1.52, 0.04), steel, 0, -0.34, 0, p);
      const base = piece(p, [0, -0.2, 0], [0, -0.4, 0], { delay: 0.05 });
      mesh(new THREE.LatheGeometry(v2([[0, -0.07], [1.38, -0.07], [1.38, 0.0], [0.7, 0.04], [0, 0.04]]), 64), graphite, 0, 0, 0, base).material.side = THREE.DoubleSide;
      const root = piece(p, [0, 0, 0], [0, 0.32, 0], { delay: 0.04 });
      root.userData.spinner = true;
      for (let i = 0; i < 14; i++) {
        const t = (i / 14) * Math.PI * 2;
        const g = new THREE.Group(); g.position.set(Math.cos(t) * 1.0, 0, Math.sin(t) * 1.0); g.rotation.y = -t; root.add(g);
        const b = mesh(new THREE.BoxGeometry(0.66, 0.035, 0.32), i % 2 ? graphite : dark, 0, 0, 0, g); b.rotation.x = 0.55;
      }
      const nose = piece(p, [0, 0, 0], [0, 0.55, 0], { spin: 0.5, delay: 0.08 });
      mesh(new THREE.LatheGeometry(v2([[0, 0.66], [0.18, 0.62], [0.42, 0.44], [0.6, 0.18], [0.7, 0], [0, 0]]), 56), steel, 0, 0, 0, nose).material.side = THREE.DoubleSide;
      mesh(tor(0.6, 0.025), black, 0, 0.14, 0, nose, false);
      const gl = piece(p, [0, 0.66, 0], [0, 0.95, 0], { delay: 0.12 });
      mesh(new THREE.SphereGeometry(0.46, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 0, 0, gl, false);
      mesh(tor(0.46, 0.03), steel, 0, 0, 0, gl, false);
      const core = piece(p, [0, 0.9, 0], [0, 1.4, 0], { delay: 0.16 });
      mesh(new THREE.SphereGeometry(0.2, 28, 16), a, 0, 0, 0, core, false);
    })();

    parts.forEach((p, i) => {
      const proxy = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, HEIGHT[i] + 0.2, 8), new THREE.MeshBasicMaterial());
      proxy.visible = false; p.add(proxy); p.userData.proxy = proxy;
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.userData.pieces.length * 6), 3));
      const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0 }));
      lines.frustumCulled = false; p.add(lines); p.userData.lines = lines;
    });

    const rest = [];
    parts.forEach((g, i) => { rest[i] = i === 0 ? HEIGHT[0] / 2 : rest[i - 1] + HEIGHT[i - 1] / 2 + HEIGHT[i] / 2 + 0.05; });
    const mid = (rest[4] + rest[0]) / 2;
    rest.forEach((_, i) => { rest[i] -= mid; });

    const group = new THREE.Group();
    parts.forEach((g) => group.add(g));
    scene.add(group);

    const axis = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0 }));
    axis.frustumCulled = false; group.add(axis);

    const scanner = new THREE.Group();
    scanner.add(new THREE.Mesh(tor(2.1, 0.03), new THREE.MeshBasicMaterial({ color: 0xffd400 })));
    scanner.add(new THREE.Mesh(new THREE.RingGeometry(0.3, 2.1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })));
    scanner.visible = false; group.add(scanner);

    const FLOOR = -4.3;
    const disc = mesh(new THREE.LatheGeometry(v2([[0, -0.08], [3.7, -0.08], [3.8, -0.04], [3.8, 0.05], [3.6, 0.08], [0, 0.08]]), 96), graphite, 0, FLOOR, 0);
    disc.material = M(0x1e1e22, 0.9, 0.38, { side: THREE.DoubleSide }); scene.add(disc);
    scene.add(mesh(tor(3.72, 0.03), accents[0], 0, FLOOR + 0.09, 0, undefined, false));
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }));
    catcher.position.y = FLOOR + 0.1; catcher.receiveShadow = true; scene.add(catcher);

    const cap = document.getElementById('cap');
    let capIdx = -1;
    const labels = hero ? [] : INFO.map((f) => {
      const el = document.createElement('div'); el.className = 'label';
      const b = document.createElement('div'); b.textContent = f.check;
      const s = document.createElement('span'); s.textContent = f.at;
      const d = document.createElement('div'); d.className = 'd'; d.textContent = f.desc;
      el.append(b, s, d); labelsEl.append(el);
      const line = document.createElementNS(SVGNS, 'line');
      const dot = document.createElementNS(SVGNS, 'circle'); dot.setAttribute('r', 5);
      leaders.append(line, dot);
      return { el, line, dot };
    });

    let S = 0, w = 0, h = 0, visible = true, hover = -1;
    const ptr = { x: 0, y: 0, sx: 0, sy: 0 }, drag = { on: false, x: 0, yaw: 0, vel: 0 };
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(9, 9), lift = [0, 0, 0, 0, 0];
    const proxies = parts.map((p) => p.userData.proxy);
    const col = new THREE.Color(), v = new THREE.Vector3(), right = new THREE.Vector3();

    function resize() {
      w = canvas.clientWidth; h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.fov = hero ? 36 : w < 900 ? 52 : 36;
      camera.updateProjectionMatrix();
    }
    function scroll() {
      if (hero) return;
      const r = section.getBoundingClientRect();
      S = clamp(-r.top / (r.height - innerHeight));
    }

    function draw(t, dt) {
      if (!drag.on) { drag.yaw += drag.vel; drag.vel *= 0.94; }
      ptr.sx += (ptr.x - ptr.sx) * 0.05; ptr.sy += (ptr.y - ptr.sy) * 0.05;

      const E1 = hero ? 0 : still ? 1 : smooth(range(S, 0.07, 0.34)) * (1 - smooth(range(S, 0.9, 1)));
      const E2 = hero ? 0 : still ? 1 : smooth(range(S, 0.28, 0.52)) * (1 - smooth(range(S, 0.86, 0.95)));
      const focus = hero ? 0 : still ? 0 : smooth(range(S, 0.5, 0.58)) * (1 - smooth(range(S, 0.85, 0.9)));
      const SC = hero ? 1 : still ? 1 : smooth(range(S, 0.52, 0.84));

      ray.setFromCamera(ndc, camera);
      const hit = E1 > 0.3 ? ray.intersectObjects(proxies, false)[0] : null;
      hover = hit ? proxies.indexOf(hit.object) : -1;
      canvas.style.cursor = drag.on ? 'grabbing' : hover >= 0 ? 'pointer' : 'grab';

      parts.forEach((g, i) => {
        lift[i] += ((hover === i ? 0.3 : 0) - lift[i]) * 0.14;
        const e = backOut(clamp((E1 - (4 - i) * 0.06) / 0.76));
        g.userData.e = e;
        const dir = i % 2 ? 1 : -1, ee = Math.min(1, e);
        g.position.y = rest[i] + (i - 2) * EXTRA * e * 1.05 + lift[i] + (still ? 0 : Math.sin(t * 0.0012 + i) * 0.05 * ee);
        g.rotation.y = dir * e * 0.5 + (still ? 0 : t * 0.00005 * dir * ee);
        g.rotation.z = Math.sin(i * 1.7) * 0.05 * e;
        const ps = g.userData.pieces, arr = g.userData.lines.geometry.attributes.position.array;
        ps.forEach((c, j) => {
          const u = c.userData, k = smooth(clamp((E2 - u.delay) / (1 - u.delay)));
          c.position.set(u.base.x + u.ex.x * k, u.base.y + u.ex.y * k, u.base.z + u.ex.z * k);
          c.rotation.y = u.ry + u.spin * k + (u.spinner && !still ? t * 0.0011 * k : 0);
          c.rotation.z = u.tilt * k;
          arr.set([u.base.x, u.base.y, u.base.z, c.position.x, c.position.y, c.position.z], j * 6);
        });
        g.userData.lines.geometry.attributes.position.needsUpdate = true;
        g.userData.lines.material.opacity = Math.min(1, E2 * 1.6) * 0.45;
      });

      const yb = parts[0].position.y - 0.9, yt = parts[4].position.y + 1.7;
      const scanY = yb + (yt - yb) * SC;
      let near = 0, nd = 9;
      accents.forEach((m, i) => {
        const found = still ? 1 : smooth(clamp((scanY - (parts[i].position.y - 0.45)) / 0.7));
        parts[i].userData.found = found;
        m.color.copy(DULL).lerp(BRIGHT.clone ? col.copy(BRIGHT) : BRIGHT, found);
        m.emissiveIntensity += ((0.05 + found * 0.8 + (hover === i ? 0.9 : 0)) - m.emissiveIntensity) * 0.2;
        const d = Math.abs(scanY - parts[i].position.y); if (d < nd) { nd = d; near = i; }
        const dm = parts[i].userData.docMat; if (dm) dm.emissiveIntensity = 0.05 + found * 0.45;
      });
      if (!hero && cap) {
        const show = w < 900 && SC > 0.05 && SC < 0.98 && focus > 0.3;
        if (show && capIdx !== near) { capIdx = near; cap.children[0].textContent = INFO[near].check; cap.children[1].textContent = INFO[near].at; cap.children[2].textContent = INFO[near].desc; }
        cap.classList.toggle('on', show);
      }
      scanner.visible = !still && focus > 0.02;
      scanner.position.y = scanY;
      const a0 = axis.geometry.attributes.position.array;
      a0[1] = parts[0].position.y - 1; a0[4] = parts[4].position.y + 1.8;
      axis.geometry.attributes.position.needsUpdate = true;
      axis.material.opacity = Math.min(1, E1 * 1.5) * 0.35;

      group.rotation.y = hero ? (still ? -0.6 : t * 0.0003) + ptr.sx * 0.5 + drag.yaw : -0.85 + S * 2.4 + ptr.sx * 0.22 + drag.yaw;
      group.rotation.x = ptr.sy * 0.05;
      group.position.x = 0;
      key.position.set(-6 + Math.sin(S * 5) * 4, 12, 7);
      const dist = hero ? (w < 700 ? 20 : 16.5) : (w < 900 ? 23 : 21) - focus * 1.2;
      camera.position.set(Math.sin(t * 0.0003) * 0.25, hero ? 3.4 : 3 + E1 * 2.4 - focus * 1.4, dist);
      camera.lookAt(0, hero ? -2.4 : -0.2 + focus * (scanY * 0.3 + 0.2), 0);
      renderer.render(scene, camera);

      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      group.updateMatrixWorld(true);
      labels.forEach((l, i) => {
        v.set(0, 0, 0).applyMatrix4(parts[i].matrixWorld).addScaledVector(right, 1.95).project(camera);
        const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
        const o = clamp(parts[i].userData.e * 1.5 - 0.35) * parts[i].userData.found;
        l.line.setAttribute('x1', x); l.line.setAttribute('y1', y);
        l.line.setAttribute('x2', x + 64 * o); l.line.setAttribute('y2', y);
        l.dot.setAttribute('cx', x); l.dot.setAttribute('cy', y);
        l.line.style.opacity = o; l.dot.style.opacity = o;
        l.el.classList.toggle('on', hover === i || (hover < 0 && focus > 0.3 && near === i));
        l.el.style.left = (x + 74) + 'px'; l.el.style.top = y + 'px'; l.el.style.opacity = o;
      });
    }

    let last = 0, ema = 16, bad = 0, shadowsOn = true;
    function loop(t) {
      const dt = last ? t - last : 16; last = t; ema += (dt - ema) * 0.05;
      if (visible) {
        draw(t, dt);
        bad = ema > 30 && t > 3000 ? bad + 1 : 0;
        if (bad > 45) {
          bad = 0;
          if (pr > 1) { pr = Math.max(1, pr - 0.25); renderer.setPixelRatio(pr); resize(); }
          else if (shadowsOn) { shadowsOn = false; key.castShadow = false; catcher.visible = false; }
        }
      }
      requestAnimationFrame(loop);
    }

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
  }

  const fonts = document.fonts && document.fonts.load
    ? Promise.race([Promise.all([document.fonts.load('700 44px "JetBrains Mono"'), document.fonts.load('500 18px "JetBrains Mono"')]), new Promise((r) => setTimeout(r, 1800))])
    : Promise.resolve();
  fonts.catch(() => {}).then(() => {
    document.querySelectorAll('canvas[data-stack]').forEach((c) => start(c, true));
    const g = document.getElementById('gl');
    if (g) start(g, false);
  });
})();
