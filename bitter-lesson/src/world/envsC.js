import {
  Group, Mesh, PlaneGeometry, BoxGeometry, SphereGeometry, ConeGeometry, CylinderGeometry, CapsuleGeometry,
  InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, TubeGeometry, CatmullRomCurve3, BufferAttribute,
  DirectionalLight, Vector3, Color, DoubleSide,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, sstep, poly, rng, dummy, beams, neonBox, gridMat, tex, bx } from './kit.js';

const col = (hex) => new Color(hex);

/* ------------------------------------------------------------------ 0: classroom at golden hour */
export function envClassroom() {
  const g = new Group();
  const FLOOR = -14;
  const lam = (c, o = {}) => new MeshLambertMaterial({ color: c, ...o });
  const add = (geo, mat, x, y, z) => { const m = new Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };

  // room shell: side walls, ceiling, and a back wall with a big window opening
  const wall = lam(0x5b4fa0), trim = lam(0xf2e6c8);
  add(new BoxGeometry(0.6, 28, 29), wall, -14.3, 0, 0);
  add(new BoxGeometry(0.6, 28, 29), wall, 14.3, 0, 0);
  add(new BoxGeometry(29, 0.6, 29), lam(0xd9d0f0), 0, 14.3, 0);
  const Z = -14.3;
  add(new BoxGeometry(29, 8, 0.6), wall, 0, -10, Z);
  add(new BoxGeometry(29, 5, 0.6), wall, 0, 11.5, Z);
  add(new BoxGeometry(5.5, 15, 0.6), wall, -11.75, 1.5, Z);
  add(new BoxGeometry(5.5, 15, 0.6), wall, 11.75, 1.5, Z);
  // window frame + cross bars + sill
  add(new BoxGeometry(0.4, 15, 0.5), trim, 0, 1.5, Z + 0.1);
  add(new BoxGeometry(18, 0.4, 0.5), trim, 0, 1.5, Z + 0.1);
  add(new BoxGeometry(18.8, 0.5, 1.4), trim, 0, -6.1, Z + 0.4);
  add(new BoxGeometry(0.5, 15, 0.5), trim, -9, 1.5, Z + 0.1);
  add(new BoxGeometry(0.5, 15, 0.5), trim, 9, 1.5, Z + 0.1);
  add(new BoxGeometry(18, 0.5, 0.5), trim, 0, 9, Z + 0.1);
  // wainscot stripe
  add(new BoxGeometry(0.5, 0.8, 28.6), lam(0xe8b44a), -13.95, -7, 0);
  add(new BoxGeometry(0.5, 0.8, 28.6), lam(0xe8b44a), 13.95, -7, 0);

  // ceiling light strips
  const lightMat = new MeshBasicMaterial({ color: 0xfff1c9 });
  for (const z of [-8, 0, 8]) add(new BoxGeometry(14, 0.3, 1.2), lightMat, 0, 13.9, z);

  // ---- the world outside the window (unaffected by fog) ----
  const sky = tex(8, 256, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2a1a63'); gr.addColorStop(0.45, '#c2478f'); gr.addColorStop(0.75, '#ff8a4c'); gr.addColorStop(1, '#ffd37a');
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
  });
  add(new PlaneGeometry(520, 230), new MeshBasicMaterial({ map: sky, fog: false }), 0, 28, -150);
  add(new SphereGeometry(16, 24, 16), new MeshBasicMaterial({ color: 0xffe8a0, fog: false }), 16, -2, -140);
  const far = new MeshBasicMaterial({ color: 0x4a2a6a, fog: false });
  for (const [x, s] of [[-80, 1.6], [10, 2.2], [90, 1.7]]) {
    const hill = add(new SphereGeometry(60, 24, 12), far, x, -38, -125);
    hill.scale.set(s, 0.55, 0.8);
  }
  add(new PlaneGeometry(500, 160).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: 0x2b4a2c, fog: false }), 0, -5.5, -90);

  const pine = mergeGeometries([
    new CylinderGeometry(0.7, 0.9, 4, 6).translate(0, 2, 0),
    new ConeGeometry(5, 8, 7).translate(0, 8, 0),
    new ConeGeometry(4, 7, 7).translate(0, 12, 0),
    new ConeGeometry(2.8, 6, 7).translate(0, 16, 0),
  ]);
  const trees = new InstancedMesh(pine, new MeshLambertMaterial({ fog: false, emissive: 0x120a1a }), 70);
  const r = rng(3);
  const greens = [0x1f6b3a, 0x2f8f4a, 0x9a5a1a, 0xc9742a, 0x1a5a52];
  for (let i = 0; i < 70; i++) {
    dummy.position.set((r() - 0.5) * 150, -5.5, -28 - r() * 90);
    dummy.rotation.set(0, r() * 6, 0);
    dummy.scale.setScalar(0.7 + r() * 0.9);
    dummy.updateMatrix();
    trees.setMatrixAt(i, dummy.matrix);
    trees.setColorAt(i, col(greens[Math.floor(r() * greens.length)]));
  }
  trees.frustumCulled = false;
  g.add(trees);

  // warm light pouring in from the window
  const sun = new DirectionalLight(0xff9a5c, 2.6);
  sun.position.set(0.15, 0.25, -1);
  g.add(sun);

  // ---- boards and posters ----
  const board = tex(1024, 480, (x, w, h) => {
    x.fillStyle = '#1b3a2e'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,0.88)'; x.fillStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 4; x.lineCap = 'round';
    x.font = '64px "Comic Sans MS", cursive, sans-serif';
    x.fillText('2 + 2 = 4', 60, 110); x.fillText('a² + b² = c²', 60, 220); x.fillText('E = mc²', 60, 330);
    x.beginPath(); x.moveTo(560, 90); x.lineTo(960, 90); x.lineTo(960, 200); x.lineTo(560, 200); x.closePath(); x.stroke();
    for (let i = 1; i < 8; i++) { x.beginPath(); x.moveTo(560 + i * 50, 90); x.lineTo(560 + i * 50, 200); x.stroke(); }
    x.beginPath(); x.arc(760, 360, 70, 0, 6.3); x.stroke(); x.beginPath(); x.moveTo(760, 360); x.lineTo(830, 360); x.stroke();
  });
  const bm = new Mesh(new PlaneGeometry(18, 8.4), new MeshBasicMaterial({ map: board }));
  bm.rotation.y = -Math.PI / 2; bm.position.set(13.9, -1, -1);
  g.add(bm);
  const poster = tex(512, 256, (x, w, h) => {
    x.fillStyle = '#ffd166'; x.fillRect(0, 0, w, h);
    const cs = ['#ef476f', '#06d6a0', '#118ab2', '#7b2cbf'];
    'ABCDEF'.split('').forEach((c, i) => { x.fillStyle = cs[i % 4]; x.font = 'bold 120px sans-serif'; x.fillText(c, 20 + i * 80, 170); });
  });
  for (const z of [-7, 4]) {
    const pm = new Mesh(new PlaneGeometry(9, 4.5), new MeshBasicMaterial({ map: poster }));
    pm.rotation.y = Math.PI / 2; pm.position.set(-13.9, 2, z);
    g.add(pm);
  }

  // ---- furniture (instanced) ----
  const deskG = mergeGeometries([
    bx(3.4, 0.25, 1.8, 0, 2.1, 0),
    ...[[-1.5, -0.7], [1.5, -0.7], [-1.5, 0.7], [1.5, 0.7]].map(([x, z]) => bx(0.2, 2, 0.2, x, 1, z)),
  ]);
  const chairG = mergeGeometries([
    bx(1.5, 0.2, 1.5, 0, 1.2, 0), bx(1.5, 1.5, 0.2, 0, 2.1, -0.7),
    ...[[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([x, z]) => bx(0.15, 1.1, 0.15, x, 0.55, z)),
  ]);
  const colsX = [-9.5, -3.6, 3.6, 9.5], rowsZ = [-8, -3, 2, 7];
  const desks = new InstancedMesh(deskG, lam(0xc98a4a), 16);
  const chairs = new InstancedMesh(chairG, lam(0xffffff), 16);
  const chairCols = [0xef476f, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xb967ff];
  const rr = rng(9);
  const items = []; // everything that falls when the floor goes
  const N = 9, T = 28 / N;
  const tiles = new InstancedMesh(new BoxGeometry(T * 0.97, 0.6, T * 0.97), lam(0xffffff), N * N);
  const wood = [0xb8793c, 0xc98a4a, 0xa66a30, 0xd29a5a];
  let di = 0;
  rowsZ.forEach((z) => colsX.forEach((x) => {
    chairs.setColorAt(di, col(chairCols[Math.floor(rr() * chairCols.length)]));
    items.push({ mesh: desks, i: di, x, y: FLOOR, z, ry: 0, d: Math.hypot(x, z) / 20 * 0.2 + 0.07 });
    items.push({ mesh: chairs, i: di, x, y: FLOOR, z: z + 1.7, ry: (rr() - 0.5) * 0.3, d: Math.hypot(x, z) / 20 * 0.2 + 0.09 });
    di++;
  }));
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = (i - 4) * T, z = (j - 4) * T;
    const k = i * N + j;
    tiles.setColorAt(k, col(wood[(i * 3 + j * 5) % 4]));
    items.push({ mesh: tiles, i: k, x, y: FLOOR - 0.3, z, ry: 0, d: Math.hypot(x, z) / 20 * 0.2 + rr() * 0.03 });
  }
  items.forEach((it) => { it.ax = rr() - 0.5; it.az = rr() - 0.5; it.spin = 2 + rr() * 4; it.dx = it.x * 0.12; it.dz = it.z * 0.12; });
  // teacher's desk and a globe, standing at the front
  const big = new Mesh(deskG, lam(0x8a4f22)); big.scale.set(2, 1.2, 1.6); big.position.set(0, FLOOR, -11.5); g.add(big);
  add(new SphereGeometry(1.3, 20, 14), lam(0x2d9cdb), -2.5, FLOOR + 5.6, -11.5);
  g.add(desks, chairs, tiles);

  function update(S) {
    if (S > 2) return;
    for (const it of items) {
      const f = Math.max(0, S - 0.34 - it.d);
      dummy.position.set(it.x + it.dx * f * 6, it.y - 320 * f * f, it.z + it.dz * f * 6);
      dummy.rotation.set(it.ax * f * it.spin, it.ry, it.az * f * it.spin);
      dummy.scale.setScalar(f > 0.9 ? 0 : 1);
      dummy.updateMatrix();
      it.mesh.setMatrixAt(it.i, dummy.matrix);
    }
    desks.instanceMatrix.needsUpdate = chairs.instanceMatrix.needsUpdate = tiles.instanceMatrix.needsUpdate = true;
  }
  update(0);

  const pos = poly([[0, 0, -9.5, 13], [0.45, 0, -9, 4], [0.72, 0, -12, 2], [1, 0, -22, 0]]);
  const look = poly([[0, 0, -6, -14], [0.45, 0, -12, -2], [0.75, 0, -30, -1], [1, 0, -35, -2]]);
  return {
    group: g, update, accent: '#ff9a5c',
    fog: { color: 0x1d1236, near: 30, far: 90 },
    cam: (f) => ({ pos: pos(f), look: look(f) }),
  };
}

/* ------------------------------------------------------------------ 1: Moore's law, a staircase of chips */
const MY = (k) => 40 * (Math.exp(0.32 * k) - 1) / (Math.exp(0.32 * 11) - 1);

export function envMoore() {
  const g = new Group();
  const K = 12;
  const chips = new InstancedMesh(new BoxGeometry(20, 1.4, 20), neonBox({ fill: 0x04201c, width: 0.04, glow: 1.5 }), K);
  const dotsPer = [];
  let total = 0;
  for (let k = 0; k < K; k++) { const n = Math.max(1, Math.round(Math.pow(2, k / 2))); dotsPer.push(n); total += n * n; }
  const dots = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0xffffff }), total);
  const pins = [];
  const cA = col(0x00f5a0), cB = col(0x00d4ff), cC = col(0xff3dcb);
  let di = 0;
  for (let k = 0; k < K; k++) {
    const y = MY(k), z = -28 * k;
    dummy.position.set(0, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    chips.setMatrixAt(k, dummy.matrix);
    const t = k / (K - 1);
    const c = t < 0.5 ? cA.clone().lerp(cB, t * 2) : cB.clone().lerp(cC, t * 2 - 1);
    chips.setColorAt(k, c);
    const n = dotsPer[k];
    const size = Math.min(1.3, (16 / n) * 0.62);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      dummy.position.set(((a + 0.5) / n - 0.5) * 16, y + 0.7 + size / 2, z + ((b + 0.5) / n - 0.5) * 16);
      dummy.scale.set(size, size, size);
      dummy.updateMatrix();
      dots.setMatrixAt(di, dummy.matrix);
      dots.setColorAt(di, c);
      di++;
    }
    for (let i = 0; i < 12; i++) {
      const u = -9 + (i + 0.5) * 1.5;
      pins.push([new Vector3(u, y, z - 10), new Vector3(u, y, z - 11.6)], [new Vector3(u, y, z + 10), new Vector3(u, y, z + 11.6)],
        [new Vector3(-10, y, z + u), new Vector3(-11.6, y, z + u)], [new Vector3(10, y, z + u), new Vector3(11.6, y, z + u)]);
    }
    // support pillar down to the board
    pins.push([new Vector3(0, -12, z), new Vector3(0, y - 0.7, z)]);
  }
  chips.frustumCulled = false; dots.frustumCulled = false;
  g.add(chips, dots, beams(pins, 0.28, 0xe8c25a));

  // the exponential curve threading through every chip
  const pts = [];
  for (let i = 0; i <= 140; i++) { const k = (i / 140) * 11; pts.push(new Vector3(0, MY(k) + 4, -28 * k)); }
  const geo = new TubeGeometry(new CatmullRomCurve3(pts), 320, 0.55, 8, false);
  const cols = new Float32Array(geo.attributes.position.count * 3);
  const per = geo.attributes.position.count / 321, tc = new Color();
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const t = Math.floor(i / per) / 320;
    tc.copy(t < 0.5 ? cA.clone().lerp(cB, t * 2) : cB.clone().lerp(cC, t * 2 - 1));
    cols.set([tc.r, tc.g, tc.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(cols, 3));
  g.add(new Mesh(geo, new MeshBasicMaterial({ vertexColors: true })));

  const floor = new Mesh(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2).translate(0, -12, -150),
    gridMat({ color: 0x00d6a0, bg: 0x02100c, repeat: [90, 90], glow: 0.8 }));
  g.add(floor);

  return {
    group: g, update() {}, accent: '#00f5a0',
    fog: { color: 0x03120f, near: 30, far: 260 },
    cam: (f) => {
      const k = f * 10.5;
      return {
        pos: new Vector3(-50, MY(k) + 30, -28 * k + 8),
        look: new Vector3(0, MY(k + 2.2) + 1, -28 * (k + 2.2)),
      };
    },
  };
}

/* ------------------------------------------------------------------ 2: the library of human knowledge */
export function envLibrary() {
  const g = new Group();
  const LEN = 160;
  const lam = (c, o = {}) => new MeshLambertMaterial({ color: c, ...o });
  const r = rng(17);

  const floor = new Mesh(new PlaneGeometry(40, LEN + 40).rotateX(-Math.PI / 2).translate(0, 0, -LEN / 2),
    gridMat({ color: 0xffb454, bg: 0x1a0f06, repeat: [8, 36], glow: 0.55 }));
  g.add(floor);

  // shelving: books are the whole wall
  const jewel = [0xc0392b, 0xe67e22, 0xf1c40f, 0x16a085, 0x2980b9, 0x8e44ad, 0xd35400, 0x27ae60, 0xe84393, 0x1abc9c];
  const rows = 8;
  const books = new InstancedMesh(new BoxGeometry(1.5, 1, 1), lam(0xffffff), 3600);
  let bi = 0;
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      let z = -1;
      while (z > -LEN && bi < 3600) {
        const w = 0.5 + r() * 0.7, h = 2.1 + r() * 1.0;
        dummy.position.set(side * 18.2, 1.2 + row * 3.6 + h / 2, z - w / 2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, h, w);
        dummy.updateMatrix();
        books.setMatrixAt(bi, dummy.matrix);
        books.setColorAt(bi, col(jewel[Math.floor(r() * jewel.length)]));
        bi++; z -= w + 0.04;
      }
    }
  }
  books.count = bi;
  books.frustumCulled = false;
  g.add(books);
  const plank = lam(0x4a2a12);
  for (const side of [-1, 1]) {
    for (let row = 0; row <= rows; row++) {
      const p = new Mesh(new BoxGeometry(2.2, 0.3, LEN), plank);
      p.position.set(side * 18.3, 1 + row * 3.6, -LEN / 2);
      g.add(p);
    }
    const back = new Mesh(new BoxGeometry(0.4, 32, LEN), lam(0x2a160a));
    back.position.set(side * 19.5, 14, -LEN / 2);
    g.add(back);
  }

  // floating books drifting through the air
  const FB = 70;
  const fly = new InstancedMesh(new BoxGeometry(2.2, 0.5, 3), lam(0xffffff, { emissive: 0x2a1a05 }), FB);
  const flyState = [];
  for (let i = 0; i < FB; i++) {
    flyState.push({ x: (r() - 0.5) * 26, y: 5 + r() * 18, z: -r() * LEN, ph: r() * 6.28, s: 0.7 + r() * 0.9, sp: 0.3 + r() * 0.6 });
    fly.setColorAt(i, col(jewel[Math.floor(r() * jewel.length)]));
  }
  fly.frustumCulled = false;
  g.add(fly);

  // chalkboards (decorative sketches, not essay text)
  const boardTex = (variant) => tex(768, 448, (x, w, h) => {
    x.fillStyle = '#16322a'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,0.9)'; x.fillStyle = 'rgba(255,255,255,0.92)'; x.lineWidth = 3; x.lineCap = 'round';
    x.font = '46px "Comic Sans MS", cursive, sans-serif';
    if (variant === 0) {
      x.fillText('f(x) = x² + 1', 40, 90); x.fillText('∫ eˣ dx = eˣ', 40, 170);
      x.beginPath(); x.moveTo(60, 400); x.lineTo(60, 220); x.lineTo(380, 400); x.stroke();
      x.beginPath(); x.arc(560, 330, 80, 0, 6.3); x.stroke();
    } else if (variant === 1) {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { if ((i + j) % 2) x.fillRect(60 + i * 40, 60 + j * 40, 40, 40); }
      x.strokeRect(60, 60, 320, 320);
      x.fillText('knight to f3', 420, 120);
      x.beginPath(); x.moveTo(430, 160); x.lineTo(700, 160); x.lineTo(700, 300); x.stroke();
    } else if (variant === 2) {
      x.fillText('A → B → C', 40, 90);
      for (const [px, py] of [[200, 250], [400, 200], [600, 280], [300, 380], [520, 390]]) { x.beginPath(); x.arc(px, py, 26, 0, 6.3); x.stroke(); }
      x.beginPath(); x.moveTo(200, 250); x.lineTo(400, 200); x.lineTo(600, 280); x.moveTo(400, 200); x.lineTo(300, 380); x.moveTo(600, 280); x.lineTo(520, 390); x.stroke();
    } else {
      x.fillText('α  β  γ  δ  ε', 40, 100); x.fillText('words, phonemes,', 40, 200); x.fillText('rules, rules, rules', 40, 290);
      x.beginPath(); for (let i = 0; i < 60; i++) { const px = 60 + i * 11; const py = 380 + Math.sin(i * 0.5) * 30; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
    }
  });
  const frame = lam(0x6b4423);
  [[-9, -26, 0.5], [9, -62, -0.5], [-9, -98, 0.5], [9, -134, -0.5]].forEach(([x, z, ry], i) => {
    const grp = new Group();
    grp.position.set(x, 0, z); grp.rotation.y = ry;
    const b = new Mesh(new PlaneGeometry(13, 7.6), new MeshBasicMaterial({ map: boardTex(i % 4) })); b.position.y = 7.5;
    const fr = new Mesh(new BoxGeometry(13.6, 8.2, 0.4), frame); fr.position.set(0, 7.5, -0.25);
    for (const lx of [-5.5, 5.5]) { const leg = new Mesh(new BoxGeometry(0.4, 4, 0.4), frame); leg.position.set(lx, 2, -0.3); grp.add(leg); }
    grp.add(fr, b);
    g.add(grp);
  });

  // carved stones: dark slabs with glowing runes
  const runeCanvas = (glow) => tex(256, 512, (x, w, h) => {
    x.fillStyle = glow ? '#000' : '#8a7a62'; x.fillRect(0, 0, w, h);
    x.strokeStyle = glow ? '#ffd166' : '#3a2f22'; x.lineWidth = glow ? 6 : 5; x.lineCap = 'round';
    const rr = rng(glow ? 4 : 4);
    for (let row = 0; row < 8; row++) for (let c = 0; c < 3; c++) {
      const cx = 50 + c * 78, cy = 50 + row * 58;
      x.beginPath();
      const n = 3 + Math.floor(rr() * 3);
      for (let i = 0; i < n; i++) { const px = cx + (rr() - 0.5) * 50, py = cy + (rr() - 0.5) * 44; i ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.stroke();
    }
  });
  const stoneMat = new MeshLambertMaterial({ map: runeCanvas(false), emissiveMap: runeCanvas(true), emissive: 0xffffff });
  [[10, -14], [-12, -44], [12, -80], [-10, -116], [11, -148]].forEach(([x, z], i) => {
    const s = new Mesh(new BoxGeometry(5, 12, 1.4), stoneMat);
    s.position.set(x, 6, z); s.rotation.y = (i % 2 ? 1 : -1) * 0.35;
    g.add(s);
  });

  // people reading, shelving and teaching
  const personG = mergeGeometries([
    new CapsuleGeometry(0.55, 1.7, 4, 8).translate(0, 1.5, 0),
    new SphereGeometry(0.48, 12, 10).translate(0, 3.1, 0),
    bx(0.9, 1.1, 0.16, 0, 1.9, 0.65),
  ]);
  const ppl = new InstancedMesh(personG, lam(0xffffff, { emissive: 0x1a1008 }), 26);
  const skin = [0xff6b6b, 0x4ecdc4, 0xffd166, 0xa06cd5, 0x06d6a0, 0xf78fb3, 0x5aa9ff];
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (i < 18 ? 15.4 : 5.5 + r() * 2), z = -8 - (i / 26) * (LEN - 16) - r() * 4;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, i < 18 ? (side === 1 ? Math.PI / 2 : -Math.PI / 2) : (side === 1 ? -0.6 : 0.6) + Math.PI, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    ppl.setMatrixAt(i, dummy.matrix);
    ppl.setColorAt(i, col(skin[Math.floor(r() * skin.length)]));
  }
  ppl.frustumCulled = false;
  g.add(ppl);

  // hanging lamps
  const lamps = new InstancedMesh(new SphereGeometry(1.1, 12, 10), new MeshBasicMaterial({ color: 0xffd596 }), 14);
  for (let i = 0; i < 14; i++) { dummy.position.set((i % 2 ? 1 : -1) * 6, 27, -6 - i * 11.5); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); lamps.setMatrixAt(i, dummy.matrix); }
  lamps.frustumCulled = false;
  g.add(lamps);

  const warm = new DirectionalLight(0xffc07a, 1.4);
  warm.position.set(0, 1, 0.4);
  g.add(warm);

  function update(S, time) {
    for (let i = 0; i < FB; i++) {
      const s = flyState[i];
      dummy.position.set(s.x + Math.sin(time * s.sp + s.ph) * 1.5, s.y + Math.sin(time * 0.8 + s.ph) * 0.8, s.z);
      dummy.rotation.set(Math.sin(time * 0.5 + s.ph) * 0.5, time * s.sp + s.ph, Math.cos(time * 0.4 + s.ph) * 0.5);
      dummy.scale.setScalar(s.s);
      dummy.updateMatrix();
      fly.setMatrixAt(i, dummy.matrix);
    }
    fly.instanceMatrix.needsUpdate = true;
  }

  return {
    group: g, update, accent: '#ffb454',
    fog: { color: 0x1a0f06, near: 14, far: 130 },
    cam: (f) => {
      const z = -f * 150;
      const p = new Vector3(1.2 * Math.sin(f * 7), 6 + Math.sin(f * 5) * 1.2, z);
      return { pos: p, look: new Vector3(0, 7, z - 30) };
    },
  };
}
