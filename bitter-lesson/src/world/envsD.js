import {
  Group, Mesh, PlaneGeometry, BoxGeometry, SphereGeometry, ConeGeometry, CylinderGeometry, CapsuleGeometry,
  TorusGeometry, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, DirectionalLight,
  Vector3, Color, Quaternion, AdditiveBlending, DoubleSide, BackSide,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TIME, clamp, lerp, sstep, poly, rng, dummy, beams, gridMat, patch, shaderMat, FOG_V, FOG_F, END_F, bx,
} from './kit.js';
import { buildHelix, HELIX_LENGTH } from './envsB.js';

const col = (hex) => new Color(hex);
const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ 5: the Tower of Babel */
export function envBabel() {
  const g = new Group();
  const r = rng(31);

  // ground: a wide plaza
  g.add(new Mesh(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2),
    gridMat({ color: 0xb06cff, bg: 0x120a24, repeat: [90, 90], glow: 0.5 })));

  // the tower: a spiral ramp of bricks that tightens toward the sky
  const NB = 1800;
  const brickGeo = new BoxGeometry(4, 1.6, 2.2);
  const conf = { value: 0 };
  const bricks = new InstancedMesh(brickGeo, patch(new MeshBasicMaterial({ color: 0xffffff }), {
    uniforms: { uConf: conf },
    pars: 'uniform float uConf;',
    begin: `
      float hs = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      vec3 jit = vec3(fract(hs * 13.1), fract(hs * 7.7), fract(hs * 3.3)) - 0.5;
      transformed += jit * uConf * 5.0;
      transformed.y += sin(uTime * 1.5 + hs * 20.0) * uConf * 0.8;`,
    color: `
      float hh = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      vec3 rnd = 0.55 + 0.45 * cos(6.2831 * (hh + vec3(0.0, 0.33, 0.67)));
      vColor.rgb = mix(vColor.rgb, rnd, uConf * 0.92);`,
  }), NB);
  let th = 0;
  const sand = col(0xe0b56e), rose = col(0xff6f91);
  for (let j = 0; j < NB; j++) {
    const R = 26 * (1 - 0.8 * (j / NB));
    th += 4.0 / R;
    dummy.position.set(Math.cos(th) * R, 0.8 + j * 0.05, Math.sin(th) * R);
    dummy.rotation.set(0, -th - Math.PI / 2, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bricks.setMatrixAt(j, dummy.matrix);
    bricks.setColorAt(j, sand.clone().lerp(rose, j / NB));
  }
  bricks.frustumCulled = false;
  g.add(bricks);

  // people, in pairs, talking; some pairs are a person and a computer
  const personG = mergeGeometries([
    new CapsuleGeometry(0.6, 1.9, 4, 8).translate(0, 1.6, 0),
    new SphereGeometry(0.52, 12, 10).translate(0, 3.3, 0),
  ]);
  const compG = mergeGeometries([
    bx(2.6, 1.9, 0.25, 0, 3.0, 0), bx(0.3, 1.6, 0.3, 0, 1.6, 0), bx(1.8, 0.2, 1.0, 0, 0.7, 0),
  ]);
  const PAIRS = 16;
  const ppl = new InstancedMesh(personG, new MeshLambertMaterial({ emissive: 0x160a24 }), PAIRS * 2);
  const comps = new InstancedMesh(compG, new MeshBasicMaterial({ color: 0xffffff }), 5);
  const palette = [0xff6b6b, 0x4ecdc4, 0xffd166, 0xa06cd5, 0x06d6a0, 0xf78fb3, 0x5aa9ff, 0xff9f1c];
  const rings = [];
  let pi = 0, ci = 0;
  const heads = [];
  const RING_R = 50;
  for (let i = 0; i < PAIRS; i++) {
    const a = (i / PAIRS) * TAU + 0.15;
    const cx = Math.cos(a) * RING_R, cz = Math.sin(a) * RING_R;
    const tx = -Math.sin(a), tz = Math.cos(a);
    const toCompute = i % 3 === 2 && ci < 5;
    for (const side of [-1, 1]) {
      const x = cx + tx * 9 * side, z = cz + tz * 9 * side;
      const faceAng = Math.atan2(-tx * side, -tz * side);
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, faceAng, 0);
      dummy.scale.setScalar(3);
      dummy.updateMatrix();
      if (toCompute && side === 1) {
        comps.setMatrixAt(ci, dummy.matrix);
        comps.setColorAt(ci, col(0x39ff9a));
        ci++;
      } else {
        ppl.setMatrixAt(pi, dummy.matrix);
        ppl.setColorAt(pi, col(palette[Math.floor(r() * palette.length)]));
        pi++;
        heads.push(new Vector3(x, 10, z));
      }
      // sound rings travelling toward the partner
      for (let k = 0; k < 3; k++) {
        rings.push({ pos: new Vector3(x - tx * side * 0.6, 10.2, z - tz * side * 0.6), dir: new Vector3(-tx * side, 0, -tz * side), ph: k / 3 + r() * 0.1, c: palette[(i + k) % palette.length] });
      }
    }
  }
  ppl.count = pi; comps.count = ci;
  g.add(ppl, comps);

  const ringMat = patch(new MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false }), {
    pars: '',
    begin: `
      float ph = fract(uTime * 0.5 + instanceMatrix[3].x * 0.071 + instanceMatrix[3].z * 0.053);
      transformed *= 0.4 + 2.2 * ph;
      transformed.z += ph * 3.4;`,
    color: `vColor *= 1.0 - fract(uTime * 0.5 + instanceMatrix[3].x * 0.071 + instanceMatrix[3].z * 0.053);`,
  });
  const sound = new InstancedMesh(new TorusGeometry(1.5, 0.14, 6, 28), ringMat, rings.length);
  const q = new Quaternion(), fwd = new Vector3(0, 0, 1);
  rings.forEach((rg, i) => {
    dummy.position.copy(rg.pos);
    dummy.quaternion.copy(q.setFromUnitVectors(fwd, rg.dir));
    dummy.scale.setScalar(2.6);
    dummy.updateMatrix();
    sound.setMatrixAt(i, dummy.matrix);
    sound.setColorAt(i, col(rg.c));
  });
  sound.frustumCulled = false;
  g.add(sound);

  // babel fish: small yellow fish circling the speakers' heads
  const fishG = mergeGeometries([
    new SphereGeometry(0.5, 10, 8).scale(0.6, 0.55, 1.4),
    new ConeGeometry(0.4, 0.8, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.95),
  ]);
  const fish = new InstancedMesh(fishG, new MeshBasicMaterial({ color: 0xffe14d }), heads.length);
  fish.frustumCulled = false;
  g.add(fish);

  // soft ring of light at the foot of the tower
  const halo = new Mesh(new TorusGeometry(RING_R, 0.35, 6, 96).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: 0xb06cff }));
  halo.position.y = 0.2;
  g.add(halo);

  function update(S, time) {
    conf.value = sstep(5.3, 5.85, S);
    heads.forEach((h, i) => {
      const a = time * 1.6 + i * 1.3;
      dummy.position.set(h.x + Math.cos(a) * 4.5, h.y + 1.5 + Math.sin(a * 1.7) * 1.0, h.z + Math.sin(a) * 4.5);
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.scale.setScalar(2.6);
      dummy.updateMatrix();
      fish.setMatrixAt(i, dummy.matrix);
    });
    fish.instanceMatrix.needsUpdate = true;
  }

  return {
    group: g, update, accent: '#ffd166',
    fog: { color: 0x1a0b2e, near: 40, far: 300 },
    cam: (f) => {
      const a = 0.4 + f * 1.1 * Math.PI;
      const R = 78 - f * 12;
      const y = 9 + f * 42;
      return {
        pos: new Vector3(Math.cos(a) * R, y, Math.sin(a) * R),
        look: new Vector3(0, 24 + f * 30, 0),
      };
    },
  };
}

/* ------------------------------------------------------------------ 8: down into the ocean, through the helix */
function lightShafts(n, h, seed) {
  const r = rng(seed);
  const m = new InstancedMesh(new BoxGeometry(4, h, 0.2), new MeshBasicMaterial({ color: 0x6fd6ff, transparent: true, opacity: 0.07, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }), n);
  for (let i = 0; i < n; i++) {
    dummy.position.set((r() - 0.5) * 120, -h / 2, (r() - 0.5) * 120 - 20);
    dummy.rotation.set((r() - 0.5) * 0.25, r() * 3, (r() - 0.5) * 0.25);
    dummy.scale.set(1 + r() * 2.5, 1, 1);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
  }
  m.frustumCulled = false;
  return m;
}

export function envOcean() {
  const g = new Group();
  const h = buildHelix();
  h.rotation.x = -Math.PI / 2; // axis runs straight down
  g.add(h);
  g.add(lightShafts(22, 170, 2));
  const bed = new Mesh(new PlaneGeometry(500, 500).rotateX(-Math.PI / 2).translate(0, -(HELIX_LENGTH + 24), 0),
    gridMat({ color: 0x2a7bd6, bg: 0x021024, repeat: [50, 50], glow: 0.4 }));
  g.add(bed);

  function update(S, time) {
    h.rotation.z = time * 0.12 + S * 0.5;
  }
  return {
    group: g, update, accent: '#00e5ff',
    fog: { color: 0x031a33, near: 4, far: 120 },
    cam: (f) => {
      const y = -4 - f * (HELIX_LENGTH - 6);
      const p = new Vector3(1.2 * Math.cos(f * 8), y, 1.2 * Math.sin(f * 8));
      return { pos: p, look: new Vector3(0, y - 30, -1) };
    },
  };
}

/* ------------------------------------------------------------------ 9: a bait ball, a whale, and a great deal of complexity */
const FISH_VERT = /* glsl */ `
uniform float uTime; uniform float uR; uniform vec3 uCenter; uniform vec3 uWA; uniform vec3 uWB; uniform float uSeed;
varying vec3 vCol; varying float vAlarm;
${FOG_V}
float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
vec3 segPoint(vec3 p, vec3 a, vec3 b) {
  vec3 ab = b - a; float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); return a + ab * t;
}
vec3 fishPos(float id, float t) {
  float a = h1(id), b = h1(id + 1.7), c = h1(id + 3.1), d = h1(id + 5.3);
  float r = uR * (0.2 + 0.8 * pow(a, 0.6));
  float w = 0.3 + 0.5 * b;
  float ang = c * 6.2831 + t * w * (1.0 + 0.3 * sin(t * 0.4 + id));
  float lat = (d - 0.5) * 2.0;
  float rr = r * sqrt(1.0 - lat * lat * 0.85);
  vec3 p = vec3(cos(ang) * rr, lat * uR * 0.6 + sin(t * 0.9 + id * 3.0) * 0.8, sin(ang) * rr);
  p *= 1.0 + 0.1 * sin(t * 1.1 + a * 6.0);
  p += vec3(sin(t * 0.17) * 5.0, sin(t * 0.23) * 2.0, cos(t * 0.13) * 5.0);
  p += uCenter;
  vec3 nearest = segPoint(p, uWA, uWB);
  vec3 dl = p - nearest;
  float dist = length(dl);
  p += (dl / max(dist, 0.001)) * 26.0 * exp(-dist * dist / (2.0 * 11.0 * 11.0));
  return p;
}
void main() {
  float id = float(gl_InstanceID) + uSeed;
  float t = uTime;
  vec3 P = fishPos(id, t);
  vec3 F = normalize(fishPos(id, t + 0.08) - P + vec3(0.0001));
  vec3 Rr = normalize(cross(vec3(0.0, 1.0, 0.0), F));
  vec3 U = cross(F, Rr);
  float s = 0.7 + 0.6 * h1(id * 7.0);
  vec3 l = position * s;
  l.x += sin(t * 11.0 + id + l.z * 3.0) * 0.12 * (0.5 - l.z);
  vec3 world = P + Rr * l.x + U * l.y + F * l.z;
  vec3 nearest = segPoint(P, uWA, uWB);
  float dist = length(P - nearest);
  vAlarm = exp(-dist * dist / 400.0);
  vec3 base = mix(vec3(0.45, 0.75, 1.0), vec3(0.95, 0.97, 1.0), h1(id * 3.0));
  base = mix(base, vec3(1.0, 0.75, 0.3), step(0.93, h1(id * 5.0)));
  vCol = base * (0.65 + 0.35 * (0.5 - 0.5 * normal.y)) + vAlarm * 0.35;
  vec4 mvPosition = modelViewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FISH_FRAG = /* glsl */ `
varying vec3 vCol; varying float vAlarm;
${FOG_F}
void main() {
  gl_FragColor = vec4(vCol, 1.0);
  ${END_F}
}`;

function shoalMaterial(radius, center, seed) {
  const m = shaderMat(
    {
      uR: { value: radius },
      uCenter: { value: center },
      uWA: { value: new Vector3(1e4, 0, 0) },
      uWB: { value: new Vector3(1e4, 0, 1) },
      uSeed: { value: seed },
    },
    FISH_VERT, FISH_FRAG,
  );
  return m;
}

function buildWhale() {
  const w = new Group();
  const body = new MeshLambertMaterial({ color: 0x35508a, emissive: 0x0a1630 });
  const belly = new MeshLambertMaterial({ color: 0xbcd3ff, emissive: 0x1a2440 });
  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = w) => {
    const m = new Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
  };
  const sph = new SphereGeometry(1, 28, 20);
  add(sph, body, 0, 0, 0, 9, 8, 22);          // main body
  add(sph, belly, 0, -3.2, 3, 7.2, 5, 17);     // pale underside
  add(sph, body, 0, -1.5, 18, 6.4, 5.6, 8);    // head
  add(sph, body, 0, -5.4, 16, 4.8, 1.5, 9);    // lower jaw
  for (const s of [-1, 1]) {
    add(sph, body, s * 8.6, 6.4, 20.5, 0.7, 0.7, 0.7);         // eye ridge
    add(sph, belly, s * 9.4, -3, 8, 0.6, 1.1, 5).rotation.z = s * 0.5; // pectoral fin
  }
  // tail made of chained segments so it can swish
  const tail = new Group();
  tail.position.set(0, 0, -18);
  w.add(tail);
  let parent = tail, z = 0, sc = 5.4;
  const segs = [];
  for (let i = 0; i < 4; i++) {
    const seg = new Group();
    seg.position.z = i === 0 ? 0 : -7;
    parent.add(seg);
    add(sph, body, 0, 0, -3.5, sc, sc * 0.85, 7, seg);
    segs.push(seg);
    parent = seg; sc *= 0.7;
  }
  add(new BoxGeometry(1, 0.4, 1), body, 0, 0, -6, 7, 0.5, 4, parent).scale.set(9, 0.5, 5);
  const fluke = new Group();
  fluke.position.set(0, 0, -8);
  parent.add(fluke);
  for (const s of [-1, 1]) add(sph, body, s * 6, 0, -1, 7, 0.5, 3, fluke).rotation.y = s * 0.4;
  return { group: w, segs };
}

export function envShoal() {
  const g = new Group();
  g.add(lightShafts(18, 160, 8));
  const C = new Vector3(0, 0, -60);

  const fishGeo = mergeGeometries([
    new ConeGeometry(0.22, 1.2, 5).rotateX(Math.PI / 2),
    new BoxGeometry(0.03, 0.5, 0.32).translate(0, 0, -0.6),
  ]);
  const main = new InstancedMesh(fishGeo, shoalMaterial(15, C.clone(), 0), 2600);
  main.frustumCulled = false;
  g.add(main);
  // smaller shoals going about their business in the distance
  const extra = [[-80, 18, -150], [95, -14, -170], [30, 30, -230]].map(([x, y, z], i) => {
    const m = new InstancedMesh(fishGeo, shoalMaterial(9, new Vector3(x, y, z), 5000 * (i + 1)), 600);
    m.frustumCulled = false;
    g.add(m);
    return m;
  });

  const whale = buildWhale();
  whale.group.scale.setScalar(0.9);
  g.add(whale.group);

  const bed = new Mesh(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2).translate(0, -70, -80),
    gridMat({ color: 0x2a7bd6, bg: 0x020c1e, repeat: [60, 60], glow: 0.35 }));
  g.add(bed);

  const A = new Vector3(), B = new Vector3(), dir = new Vector3();
  const start = new Vector3(-150, 22, -20), end = new Vector3(150, -12, -110);
  function update(S, time) {
    const f = S - 9;
    const t = sstep(0.08, 0.95, f);
    const pos = new Vector3().lerpVectors(start, end, t);
    pos.y += Math.sin(t * 6) * 4;
    dir.subVectors(end, start).normalize();
    whale.group.position.copy(pos);
    whale.group.rotation.y = Math.atan2(dir.x, dir.z);
    whale.group.rotation.x = -Math.asin(dir.y) * 0.8;
    whale.segs.forEach((s, i) => { s.rotation.x = Math.sin(time * 1.6 - i * 0.9) * 0.16; });
    A.copy(pos).addScaledVector(dir, -22);
    B.copy(pos).addScaledVector(dir, 22);
    for (const m of [main, ...extra]) { m.material.uniforms.uWA.value.copy(A); m.material.uniforms.uWB.value.copy(B); }
  }

  return {
    group: g, update, accent: '#5aa9ff',
    fog: { color: 0x02122a, near: 12, far: 190 },
    cam: (f) => {
      const a = 0.25 + f * Math.PI * 0.95;
      return {
        pos: new Vector3(C.x + Math.sin(a) * 46, C.y + 9 + Math.sin(a * 0.6) * 6, C.z + Math.cos(a) * 46),
        look: C.clone(),
      };
    },
  };
}
