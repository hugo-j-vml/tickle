import {
  Group, Mesh, PlaneGeometry, BoxGeometry, CylinderGeometry, TorusGeometry, SphereGeometry,
  OctahedronGeometry, TubeGeometry, InstancedMesh, MeshBasicMaterial, BufferAttribute,
  CatmullRomCurve3, Curve, Vector3, Color, BackSide, DoubleSide, AdditiveBlending,
} from 'three';
import {
  TIME, clamp, lerp, sstep, poly, rng, dummy, setBeam, beams, neonBox, gridMat, patch,
} from './kit.js';

const col = (hex) => new Color(hex);

/* ------------------------------------------------------------------ 4: speech tunnel */
export function envSpeech() {
  const g = new Group();
  const RINGS = 75;
  const PER = 40;
  const OUT = 15;

  const geo = new BoxGeometry(1.7, 1, 1.3).translate(0, 0.5, 0);
  const order = { value: 1 };
  const mat = patch(new MeshBasicMaterial({ color: 0xffffff }), {
    uniforms: { uOrder: order },
    pars: 'uniform float uOrder;',
    begin: `
      float zz = instanceMatrix[3].z;
      float hs = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float ordered = 2.2 + 1.9 * sin(zz * 0.25 - uTime * 2.0);
      float noisy = 0.3 + 4.6 * fract(hs * 7.0 + floor(uTime * 2.5 + hs * 5.0) * 0.618);
      float len = mix(noisy, ordered, uOrder);
      transformed.y *= len;`,
    color: 'vColor *= 0.35 + 0.65 * clamp(len / 3.6, 0.0, 1.0);',
  });
  const bars = new InstancedMesh(geo, mat, RINGS * PER);
  const c = new Color();
  let k = 0;
  for (let j = 0; j < RINGS; j++) {
    for (let i = 0; i < PER; i++) {
      const th = (i / PER) * Math.PI * 2;
      dummy.position.set(Math.cos(th) * OUT, Math.sin(th) * OUT, -j * 2);
      dummy.rotation.set(0, 0, th + Math.PI / 2);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bars.setMatrixAt(k, dummy.matrix);
      c.setHSL((0.02 + 0.85 * (j / RINGS) + 0.06 * Math.sin(th * 3)) % 1, 0.95, 0.5);
      bars.setColorAt(k, c);
      k++;
    }
  }
  bars.frustumCulled = false;
  g.add(bars);

  const shell = new Mesh(new CylinderGeometry(15.6, 15.6, 152, 40, 1, true).rotateX(Math.PI / 2).translate(0, 0, -75),
    new MeshBasicMaterial({ color: 0x1c0a14, side: BackSide }));
  g.add(shell);

  function update(S) {
    order.value = 1 - sstep(4.3, 4.85, S);
  }
  return {
    group: g, update, accent: '#ff9f1c',
    fog: { color: 0x1c0a05, near: 10, far: 95 },
    cam: (f) => {
      const p = new Vector3(1.4 * Math.sin(f * 6), 1.4 * Math.cos(f * 5), -150 * f);
      return { pos: p, look: new Vector3(0, 0, p.z - 30) };
    },
  };
}

/* ------------------------------------------------------------------ 5: vision (hand-built shapes -> conv layers) */
function cubeEdges(c, s) {
  const p = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) p.push(new Vector3(c.x + x * s, c.y + y * s, c.z + z * s));
  const seg = [];
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
    const d = (i ^ j);
    if (d === 1 || d === 2 || d === 4) seg.push([p[i], p[j]]);
  }
  return seg;
}
function cylinderEdges(c, r, h) {
  const seg = [];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    for (const y of [-h / 2, h / 2]) {
      seg.push([new Vector3(c.x + Math.cos(a0) * r, c.y + y, c.z + Math.sin(a0) * r), new Vector3(c.x + Math.cos(a1) * r, c.y + y, c.z + Math.sin(a1) * r)]);
    }
    if (i % 2 === 0) seg.push([new Vector3(c.x + Math.cos(a0) * r, c.y - h / 2, c.z + Math.sin(a0) * r), new Vector3(c.x + Math.cos(a0) * r, c.y + h / 2, c.z + Math.sin(a0) * r)]);
  }
  return seg;
}

export function envVision() {
  const g = new Group();

  // hand-engineered features (edges, cylinders) that fall apart as you pass
  const shapes = [];
  const defs = [
    { z: -26, make: () => cubeEdges(new Vector3(0, 0, 0), 4.5), x: -9.5, y: 3, color: 0x2af598 },
    { z: -26, make: () => cylinderEdges(new Vector3(0, 0, 0), 4.5, 11), x: 9.5, y: 0, color: 0x00d4ff },
    { z: -54, make: () => cylinderEdges(new Vector3(0, 0, 0), 4, 10), x: -9.5, y: 2, color: 0xffd166 },
    { z: -54, make: () => cubeEdges(new Vector3(0, 0, 0), 4), x: 9.5, y: -2, color: 0xff6ec4 },
  ];
  for (const d of defs) {
    const m = beams(d.make(), 0.16, d.color);
    const holder = new Group();
    holder.position.set(d.x, d.y, d.z);
    holder.add(m);
    g.add(holder);
    shapes.push({ holder, z: d.z, base: new Vector3(d.x, d.y, d.z) });
  }

  // convolution layers: stacked grids, each smaller than the last
  const layerColors = [0x2af598, 0x00d4ff, 0x6c8cff, 0xb967ff, 0xff6ec4, 0xffd166];
  for (let L = 0; L < 6; L++) {
    const n = 15 - 2 * L;
    const mesh = new InstancedMesh(new BoxGeometry(2.4, 2.4, 0.8), neonBox({ fill: 0x061620, width: 0.1, glow: 1.5, pulse: 1 }), n * n);
    const base = col(layerColors[L]);
    let i = 0;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      dummy.position.set((a - (n - 1) / 2) * 4, (b - (n - 1) / 2) * 4, -86 - L * 24);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, base);
      i++;
    }
    mesh.frustumCulled = false;
    g.add(mesh);
  }

  function update(S, time, cam) {
    for (const s of shapes) {
      const t = sstep(0, 1, clamp((s.z + 2 - cam.z) / 16));
      const sc = 1 - t;
      s.holder.visible = sc > 0.01;
      s.holder.scale.setScalar(Math.max(0.001, sc));
      s.holder.rotation.set(t * 2.4, t * 3.1, t * 1.7);
      s.holder.position.copy(s.base).add(new Vector3(0, -t * 8, 0));
    }
  }
  const zEnd = -215;
  return {
    group: g, update, accent: '#2af598',
    fog: { color: 0x03141c, near: 20, far: 170 },
    cam: (f) => {
      const p = new Vector3(2, 2, zEnd * f);
      return { pos: p, look: new Vector3(2, 2, p.z - 30) };
    },
  };
}

/* ------------------------------------------------------------------ 6: the roller coaster (plateau vs scaling) */
const E = (u) => (Math.exp(3.2 * u) - 1) / (Math.exp(3.2) - 1);
const scaleRail = (u) => new Vector3(3, -10 + 70 * E(u), -220 * u);
const plateauRail = (u) => new Vector3(-3, -10 + 24 * (1 - Math.exp(-5 * u)), -220 * u);

function railTube(fn, c0, c1, radius) {
  const pts = [];
  for (let i = 0; i <= 90; i++) pts.push(fn(i / 90));
  const geo = new TubeGeometry(new CatmullRomCurve3(pts), 240, radius, 8, false);
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  const rows = 241;
  const per = n / rows;
  const a = col(c0), b = col(c1), t = new Color();
  for (let i = 0; i < n; i++) {
    t.copy(a).lerp(b, Math.floor(i / per) / (rows - 1));
    colors.set([t.r, t.g, t.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  return new Mesh(geo, new MeshBasicMaterial({ vertexColors: true }));
}

export function envCoaster() {
  const g = new Group();
  g.add(railTube(scaleRail, 0xff3d81, 0x00e5ff, 0.5));
  g.add(railTube(plateauRail, 0xffb703, 0xffe08a, 0.5));

  // pylons down to the floor + ties
  const FLOOR = -45;
  const pyl = [];
  for (let i = 0; i <= 44; i++) {
    for (const fn of [scaleRail, plateauRail]) {
      const p = fn(i / 44);
      pyl.push([new Vector3(p.x, FLOOR, p.z), p]);
    }
  }
  g.add(beams(pyl, 0.12, 0x6a4cff));
  const ties = [];
  for (let i = 0; i <= 110; i++) {
    const p = scaleRail(i / 110);
    ties.push([new Vector3(p.x - 1.4, p.y, p.z), new Vector3(p.x + 1.4, p.y, p.z)]);
    const q = plateauRail(i / 110);
    ties.push([new Vector3(q.x - 1.4, q.y, q.z), new Vector3(q.x + 1.4, q.y, q.z)]);
  }
  g.add(beams(ties, 0.1, 0xffffff));

  // four gates: the four observations
  const gateCols = [0xffb703, 0xff7a59, 0xff3d81, 0xb967ff];
  gateCols.forEach((cHex, i) => {
    const u = 0.2 + i * 0.2;
    const p = scaleRail(u);
    const ahead = scaleRail(u + 0.01);
    const m = new Mesh(new TorusGeometry(8, 0.45, 8, 48), new MeshBasicMaterial({ color: cHex }));
    m.position.copy(p).add(new Vector3(-1, 2, 0));
    m.lookAt(ahead.clone().add(new Vector3(-1, 2, 0)));
    g.add(m);
  });

  const floor = new Mesh(new PlaneGeometry(700, 700).rotateX(-Math.PI / 2).translate(0, FLOOR, -110),
    gridMat({ color: 0xff3d81, bg: 0x14060e, repeat: [70, 70], glow: 0.7 }));
  g.add(floor);

  return {
    group: g, update() {}, accent: '#ff3d81',
    fog: { color: 0x14060e, near: 40, far: 330 },
    cam: (f) => {
      const p = scaleRail(f).add(new Vector3(0, 2.4, 0));
      const ahead = scaleRail(f + 0.07).add(new Vector3(0, 1.5, 0));
      return { pos: p, look: ahead };
    },
  };
}

/* ------------------------------------------------------------------ 7: helix (search + learning merge) */
const HL = 170;
const hel = (z) => {
  const s = Math.abs(z) / HL;
  const theta = Math.abs(z) * 0.075;
  const off = Math.PI * (1 - sstep(0.45, 1, s));
  const R = 6.5 + 7 * s;
  return { theta, off, R };
};
const strandPt = (z, sign) => {
  const { theta, off, R } = hel(z);
  const a = theta + sign * off * 0.5;
  return new Vector3(Math.cos(a) * R, Math.sin(a) * R, z);
};

function strandTube(sign, cA) {
  const pts = [];
  for (let i = 0; i <= 260; i++) pts.push(strandPt(-(i / 260) * HL, sign));
  const geo = new TubeGeometry(new CatmullRomCurve3(pts), 520, 0.9, 8, false);
  const n = geo.attributes.position.count;
  const per = n / 521;
  const colors = new Float32Array(n * 3);
  const a = col(cA), y = col(0xffe66d), t = new Color();
  for (let i = 0; i < n; i++) {
    const u = Math.floor(i / per) / 520;
    t.copy(a).lerp(y, sstep(0.45, 1, u));
    colors.set([t.r, t.g, t.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  return new Mesh(geo, new MeshBasicMaterial({ vertexColors: true }));
}

export function envHelix() {
  const g = new Group();
  const h = new Group();
  g.add(h);
  h.add(strandTube(1, 0x00e5ff), strandTube(-1, 0xff3dcb));

  const rungs = [];
  for (let z = -2; z > -HL; z -= 2.5) {
    const a = strandPt(z, 1), b = strandPt(z, -1);
    if (a.distanceTo(b) > 0.8) rungs.push([a, b]);
  }
  h.add(beams(rungs, 0.22, 0xb967ff));

  // a faint outer tunnel so it reads as a space, not just a ribbon
  const shell = new Mesh(new CylinderGeometry(18, 18, HL + 20, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, -HL / 2),
    gridMat({ color: 0x5b4cff, bg: 0x060a1c, repeat: [32, 34], glow: 0.25 }));
  shell.material.side = BackSide;
  g.add(shell);

  function update(S, time) {
    h.rotation.z = time * 0.12 + S * 0.5;
  }
  return {
    group: g, update, accent: '#b967ff',
    fog: { color: 0x060a1c, near: 12, far: 120 },
    cam: (f) => {
      const p = new Vector3(1.2 * Math.cos(f * 8), 1.2 * Math.sin(f * 8), -HL * f);
      return { pos: p, look: new Vector3(0, 0, p.z - 30) };
    },
  };
}

/* ------------------------------------------------------------------ 8: the knot draws itself */
class Knot extends Curve {
  getPoint(t, target = new Vector3()) {
    const ph = t * Math.PI * 2;
    const r = 26 + 9 * Math.cos(7 * ph);
    return target.set(r * Math.cos(3 * ph), r * Math.sin(3 * ph), 9 * Math.sin(7 * ph));
  }
}

export function envFinale() {
  const g = new Group();
  const centre = new Group();
  centre.position.set(0, 0, -70);
  g.add(centre);

  const curve = new Knot();
  const TUB = 1200, RAD = 10;
  const geo = new TubeGeometry(curve, TUB, 1.9, RAD, true);
  const n = geo.attributes.position.count;
  const per = n / (TUB + 1);
  const colors = new Float32Array(n * 3);
  const t = new Color();
  for (let i = 0; i < n; i++) {
    t.setHSL((Math.floor(i / per) / TUB) * 3 % 1, 0.9, 0.58);
    colors.set([t.r, t.g, t.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  const knot = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true }));
  centre.add(knot);

  const agent = new Group();
  agent.add(new Mesh(new SphereGeometry(2.4, 20, 14), new MeshBasicMaterial({ color: 0xffffff })));
  agent.add(new Mesh(new SphereGeometry(6, 20, 14), new MeshBasicMaterial({ color: 0xff9bf0, transparent: true, opacity: 0.25, blending: AdditiveBlending, depthWrite: false })));
  centre.add(agent);

  // drifting debris: the many things we did not build in
  const r = rng(5);
  const deb = new InstancedMesh(new OctahedronGeometry(1.4), new MeshBasicMaterial({ color: 0xffffff }), 160);
  const hsl = new Color();
  for (let i = 0; i < 160; i++) {
    const a = r() * 6.28, b = Math.acos(2 * r() - 1), rad = 55 + r() * 70;
    dummy.position.set(rad * Math.sin(b) * Math.cos(a), rad * Math.cos(b) * 0.6, rad * Math.sin(b) * Math.sin(a));
    dummy.rotation.set(r() * 6, r() * 6, r() * 6);
    dummy.scale.setScalar(0.5 + r() * 1.6);
    dummy.updateMatrix();
    deb.setMatrixAt(i, dummy.matrix);
    hsl.setHSL(r(), 0.8, 0.6);
    deb.setColorAt(i, hsl);
  }
  deb.frustumCulled = false;
  centre.add(deb);

  const indexPerSeg = RAD * 6;
  const tmp = new Vector3();
  function update(S, time) {
    const rev = sstep(8.0, 8.85, S);
    geo.setDrawRange(0, Math.max(3, Math.floor(rev * TUB)) * indexPerSeg);
    curve.getPoint(rev % 1, tmp);
    agent.position.copy(tmp);
    agent.visible = rev < 0.999;
    centre.rotation.y = time * 0.05;
    deb.rotation.y = -time * 0.02;
  }
  const pos = poly([[0, 0, 0, 0], [0.5, 65, 18, -10], [1, -45, 28, -185]]);
  return {
    group: g, update, accent: '#ff6ec4',
    fog: { color: 0x0a0414, near: 40, far: 420 },
    cam: (f) => ({ pos: pos(f), look: new Vector3(0, 0, -70) }),
  };
}
