import {
  Group, Mesh, PlaneGeometry, BoxGeometry, CylinderGeometry, TorusGeometry, SphereGeometry,
  OctahedronGeometry, TubeGeometry, InstancedMesh, MeshBasicMaterial, BufferAttribute,
  CatmullRomCurve3, Curve, Vector3, Color, BackSide, DoubleSide, AdditiveBlending,
} from 'three';
import {
  TIME, clamp, lerp, sstep, poly, rng, dummy, setBeam, beams, neonBox, gridMat, patch, shaderMat, FOG_V, FOG_F, END_F,
} from './kit.js';

const col = (hex) => new Color(hex);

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

/* ------------------------------------------------------------------ 7: the roller coaster (up, up, up... then the ocean) */
const E = (u) => (Math.exp(3.2 * u) - 1) / (Math.exp(3.2) - 1);
export const WATER_Y = -70;
const scaleY = (u) => -10 + 330 * E(u) - 440 * Math.pow(sstep(0.76, 1, u), 1.5);
const scaleRail = (u) => new Vector3(3, scaleY(u), -300 * u);
const plateauRail = (u) => new Vector3(-3, -10 + 24 * (1 - Math.exp(-5 * u)), -300 * u);

function railTube(fn, u1, c0, c1, radius) {
  const pts = [];
  for (let i = 0; i <= 160; i++) pts.push(fn((i / 160) * u1));
  const geo = new TubeGeometry(new CatmullRomCurve3(pts), 400, radius, 8, false);
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  const rows = 401;
  const per = n / rows;
  const a = col(c0), b = col(c1), t = new Color();
  for (let i = 0; i < n; i++) {
    t.copy(a).lerp(b, Math.floor(i / per) / (rows - 1));
    colors.set([t.r, t.g, t.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  return new Mesh(geo, new MeshBasicMaterial({ vertexColors: true }));
}

function waterMaterial() {
  return shaderMat(
    {},
    /* glsl */ `
    uniform float uTime; varying float vH; varying vec3 vW;
    ${FOG_V}
    void main() {
      vec3 p = position;
      float h = 1.6 * sin(p.x * 0.05 + uTime * 0.8) + 1.2 * sin(p.z * 0.07 + uTime * 1.1) + 0.7 * sin((p.x + p.z) * 0.16 - uTime * 1.6);
      p.y += h; vH = h; vW = p;
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
    /* glsl */ `
    varying float vH; varying vec3 vW;
    ${FOG_F}
    void main() {
      vec3 deep = vec3(0.01, 0.10, 0.28), light = vec3(0.10, 0.62, 0.95);
      vec3 col = mix(deep, light, smoothstep(-2.8, 2.8, vH));
      float hc = vH * 0.9;
      float contour = 1.0 - min(abs(fract(hc - 0.5) - 0.5) / max(fwidth(hc), 1e-5), 1.0);
      vec2 c = vW.xz / 24.0;
      vec2 g = abs(fract(c - 0.5) - 0.5) / max(fwidth(c), vec2(1e-5));
      float grid = 1.0 - min(min(g.x, g.y), 1.0);
      col += vec3(0.35, 0.85, 1.0) * (contour * 0.35 + grid * 0.25);
      gl_FragColor = vec4(col, 1.0);
      ${END_F}
    }`,
  );
}

export function envCoaster() {
  const g = new Group();
  g.add(railTube(scaleRail, 0.96, 0xff3d81, 0x00e5ff, 0.55));
  g.add(railTube(plateauRail, 1, 0xffb703, 0xffe08a, 0.55));

  const pyl = [];
  for (let i = 0; i <= 56; i++) {
    for (const fn of [scaleRail, plateauRail]) {
      const p = fn((i / 56) * 0.92);
      if (p.y > WATER_Y + 3) pyl.push([new Vector3(p.x, WATER_Y, p.z), p]);
    }
  }
  g.add(beams(pyl, 0.14, 0x6a4cff));
  const ties = [];
  for (let i = 0; i <= 150; i++) {
    const p = scaleRail((i / 150) * 0.72);
    ties.push([new Vector3(p.x - 1.4, p.y, p.z), new Vector3(p.x + 1.4, p.y, p.z)]);
    const q = plateauRail(i / 150);
    ties.push([new Vector3(q.x - 1.4, q.y, q.z), new Vector3(q.x + 1.4, q.y, q.z)]);
  }
  g.add(beams(ties, 0.1, 0xffffff));

  // four gates: the four observations
  [0xffb703, 0xff7a59, 0xff3d81, 0xb967ff].forEach((cHex, i) => {
    const u = 0.14 + i * 0.16;
    const off = new Vector3(-1, 2, 0);
    const p = scaleRail(u).add(off);
    const m = new Mesh(new TorusGeometry(8, 0.45, 8, 48), new MeshBasicMaterial({ color: cHex }));
    m.position.copy(p);
    m.lookAt(scaleRail(u + 0.01).add(off));
    g.add(m);
  });

  const sea = new Mesh(new PlaneGeometry(1600, 1600, 220, 220).rotateX(-Math.PI / 2).translate(0, WATER_Y, -150), waterMaterial());
  sea.frustumCulled = false;
  g.add(sea);

  return {
    group: g, update() {}, accent: '#ff3d81',
    fog: { color: 0x241048, near: 60, far: 520 },
    cam: (f) => {
      const p = scaleRail(f).add(new Vector3(0, 2.4, 0));
      const lu = Math.min(f + 0.05, 1);
      const look = scaleRail(lu).add(new Vector3(0, 1.5, 0));
      look.y -= Math.max(0, f + 0.05 - 1) * 900;
      return { pos: p, look };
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

export function buildHelix() {
  const h = new Group();
  h.add(strandTube(1, 0x00e5ff), strandTube(-1, 0xff3dcb));
  const rungs = [];
  for (let z = -2; z > -HL; z -= 2.5) {
    const a = strandPt(z, 1), b = strandPt(z, -1);
    if (a.distanceTo(b) > 0.8) rungs.push([a, b]);
  }
  h.add(beams(rungs, 0.22, 0xb967ff));
  return h;
}
export const HELIX_LENGTH = HL;
