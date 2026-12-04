import {
  Group, Mesh, PlaneGeometry, BoxGeometry, CylinderGeometry, TorusGeometry, SphereGeometry,
  InstancedMesh, InstancedBufferAttribute, MeshBasicMaterial, MeshLambertMaterial, ShaderMaterial,
  LatheGeometry, Vector2, Vector3, Color, BackSide, DoubleSide, UniformsLib, UniformsUtils,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  TIME, clamp, lerp, sstep, poly, rng, dummy, setBeam, neonBox, gridMat, patch,
} from './kit.js';

const col = (hex) => new Color(hex);

/* ------------------------------------------------------------------ 0: cube room */
export function envCube() {
  const g = new Group();
  const N = 9;
  const T = 28 / N;

  const wallMat = gridMat({ color: 0x7a6cff, bg: 0x080620, repeat: [14, 14], glow: 1.0 });
  const wall = (pos, rot) => {
    const m = new Mesh(new PlaneGeometry(28, 28), wallMat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    g.add(m);
  };
  wall([0, 0, -14], [0, 0, 0]);
  wall([-14, 0, 0], [0, Math.PI / 2, 0]);
  wall([14, 0, 0], [0, -Math.PI / 2, 0]);
  wall([0, 14, 0], [Math.PI / 2, 0, 0]);

  // glowing edge beams of the cube (no floor edges: the floor is about to go)
  const beamMat = new MeshBasicMaterial({ color: 0xa79bff });
  const edge = (w, h, d, x, y, z) => {
    const m = new Mesh(new BoxGeometry(w, h, d), beamMat);
    m.position.set(x, y, z);
    g.add(m);
  };
  for (const sx of [-14, 14]) {
    for (const sz of [-14, 14]) edge(0.35, 28, 0.35, sx, 0, sz);
    edge(0.35, 0.35, 28, sx, 14, 0);
  }
  edge(28, 0.35, 0.35, 0, 14, -14);
  edge(28, 0.35, 0.35, 0, 14, 14);

  const light = new Mesh(new PlaneGeometry(10, 10), new MeshBasicMaterial({ color: 0xd9d3ff, fog: false }));
  light.rotation.x = Math.PI / 2;
  light.position.y = 13.9;
  g.add(light);

  // floor tiles, instanced; they fall away as you scroll
  const tiles = new InstancedMesh(new BoxGeometry(T * 0.94, 0.6, T * 0.94), neonBox({ fill: 0x0b0a28, width: 0.05, glow: 1.4 }), N * N);
  tiles.frustumCulled = false;
  const tile = [];
  const r = rng(7);
  const c1 = col(0x00e5ff);
  const c2 = col(0xff3d81);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const k = i * N + j;
      const x = (i - (N - 1) / 2) * T;
      const z = (j - (N - 1) / 2) * T;
      tiles.setColorAt(k, c1.clone().lerp(c2, (i + j) / (2 * N - 2)));
      const d = Math.hypot(x, z);
      tile.push({
        x, z,
        delay: (d / 20) * 0.2 + r() * 0.04,
        ax: r() - 0.5, az: r() - 0.5, spin: 2 + r() * 4,
        dx: x * 0.12, dz: z * 0.12,
      });
    }
  }
  g.add(tiles);

  const FLOOR = -14.3;
  function update(S) {
    if (S > 2) return;
    for (let k = 0; k < tile.length; k++) {
      const t = tile[k];
      const f = Math.max(0, S - 0.34 - t.delay);
      dummy.position.set(t.x + t.dx * f * 6, FLOOR - 320 * f * f, t.z + t.dz * f * 6);
      dummy.rotation.set(t.ax * f * t.spin, 0, t.az * f * t.spin);
      dummy.scale.setScalar(f > 0.9 ? 0 : 1);
      dummy.updateMatrix();
      tiles.setMatrixAt(k, dummy.matrix);
    }
    tiles.instanceMatrix.needsUpdate = true;
  }

  const pos = poly([[0, 0, -8, 13], [0.45, 0, -7, 5], [0.72, 0, -12, 2], [1, 0, -22, 0]]);
  const look = poly([[0, 0, -7, -6], [0.45, 0, -13, 0], [0.75, 0, -30, -1], [1, 0, -35, -2]]);
  return {
    group: g, update, accent: '#7a6cff',
    fog: { color: 0x080620, near: 18, far: 70 },
    cam: (f) => ({ pos: pos(f), look: look(f) }),
  };
}

/* ------------------------------------------------------------------ 1: chute (Moore's law) */
export function envChute() {
  const g = new Group();
  const R = 7;
  const wall = new Mesh(
    new CylinderGeometry(R, R, 100, 48, 1, true),
    gridMat({ color: 0xff3d81, bg: 0x12031c, repeat: [24, 1], axes: [1, 0], glow: 0.9, pulse: 1 }),
  );
  wall.material.side = BackSide;
  wall.position.y = -50;
  g.add(wall);

  // ring spacing shrinks geometrically: exponentially more "compute" per metre of fall
  const COUNT = 66;
  const rings = new InstancedMesh(
    new TorusGeometry(R - 0.1, 0.13, 6, 48).rotateX(Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffffff }),
    COUNT,
  );
  let y = -2;
  let gap = 4.3;
  const a = col(0xffb703), b = col(0xff3d81), c = col(0x00e5ff);
  for (let j = 0; j < COUNT; j++) {
    dummy.position.set(0, y, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    rings.setMatrixAt(j, dummy.matrix);
    const t = j / (COUNT - 1);
    rings.setColorAt(j, t < 0.5 ? a.clone().lerp(b, t * 2) : b.clone().lerp(c, t * 2 - 1));
    y -= gap;
    gap *= 0.96;
  }
  rings.frustumCulled = false;
  g.add(rings);

  const pos = poly([[0, 0, -8, 0], [0.25, 0, -17, 0], [0.5, 0, -38, 0], [0.75, 0, -68, 0], [1, 0, -104, 0]]);
  return {
    group: g, update() {}, accent: '#ff3d81',
    fog: { color: 0x12031c, near: 6, far: 55 },
    cam: (f) => {
      const p = pos(f);
      return { pos: p, look: p.clone().add(new Vector3(0, -26, -2.5)) };
    },
  };
}

/* ------------------------------------------------------------------ 2: chess hall + search tree */
function lathe(points, seg = 28) {
  return new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), seg);
}

export function envChess() {
  const g = new Group();
  const SQ = 12;

  // board
  const light = new InstancedMesh(new BoxGeometry(SQ * 0.96, 1.2, SQ * 0.96), neonBox({ fill: 0x1a2a5c, width: 0.05, glow: 1.5 }), 32);
  const dark = new InstancedMesh(new BoxGeometry(SQ * 0.96, 1.2, SQ * 0.96), neonBox({ fill: 0x070a1c, width: 0.05, glow: 1.2 }), 32);
  let li = 0, di = 0;
  const gold = col(0xffc857), teal = col(0x2de2e6);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      dummy.position.set((i - 3.5) * SQ, -0.6, (j - 3.5) * SQ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      if ((i + j) % 2) { light.setMatrixAt(li, dummy.matrix); light.setColorAt(li++, gold); }
      else { dark.setMatrixAt(di, dummy.matrix); dark.setColorAt(di++, teal); }
    }
  }
  light.frustumCulled = false; dark.frustumCulled = false;
  g.add(light, dark);

  // pieces: lathe-turned monoliths
  const pawnG = lathe([[0, 0], [4.2, 0], [4.2, 1], [3.2, 2], [2.0, 4], [1.7, 7], [2.6, 8], [2.6, 9], [1.6, 9.6], [2.8, 11], [3.0, 12.5], [2.2, 14.2], [0, 14.8]]);
  const rookG = lathe([[0, 0], [4.6, 0], [4.6, 1.5], [3.3, 2.8], [3.1, 13], [4.5, 14], [4.5, 17], [0, 17]]);
  const kingBody = lathe([[0, 0], [5, 0], [5, 1.6], [3.6, 3], [2.6, 14], [4.2, 15.4], [3.0, 17], [3.6, 20], [2.2, 22.5], [0, 23]]);
  const kingG = mergeGeometries([
    kingBody,
    new BoxGeometry(1.2, 5, 1.2).translate(0, 25.5, 0),
    new BoxGeometry(4, 1.2, 1.2).translate(0, 26.2, 0),
  ]);
  const mat = () => new MeshLambertMaterial({ emissive: 0x0a0720 });
  const pawns = new InstancedMesh(pawnG, mat(), 16 + 8);
  const rooks = new InstancedMesh(rookG, mat(), 4);
  const kings = new InstancedMesh(kingG, mat(), 4);
  let pi = 0, ri = 0, ki = 0;
  const white = col(0x9fb0f0), black = col(0xa040f0);
  const put = (mesh, idx, x, z, sy, color) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, sy, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
    mesh.setColorAt(idx, color);
  };
  for (const [side, zp, zb, color] of [[1, 30, 42, white], [-1, -30, -42, black]]) {
    for (let f = 0; f < 8; f++) {
      const x = (f - 3.5) * SQ;
      put(pawns, pi++, x, zp, 1, color);
      if (f === 0 || f === 7) put(rooks, ri++, x, zb, 1, color);
      else if (f === 3 || f === 4) put(kings, ki++, x, zb, f === 3 ? 1 : 0.85, color);
      else put(pawns, pi++, x, zb, 1.6, color);
    }
  }
  pawns.count = pi; rooks.count = ri; kings.count = ki;
  g.add(pawns, rooks, kings);

  // search tree: grows from the board, branch by branch (GPU-driven growth)
  const r = rng(11);
  const branches = [];
  const grow = (start, dir, depth) => {
    const len = 22 * Math.pow(0.72, depth);
    const rad = 0.9 * Math.pow(0.7, depth);
    branches.push({ start: start.clone(), dir: dir.clone(), len, rad, depth });
    if (depth >= 6) return;
    const end = start.clone().addScaledVector(dir, len);
    const az0 = r() * 6.28;
    for (let k = 0; k < 3; k++) {
      const az = az0 + (k * 2 * Math.PI) / 3 + (r() - 0.5) * 0.6;
      const tilt = 0.55 + r() * 0.3;
      const side = new Vector3(Math.cos(az), 0, Math.sin(az));
      const away = side.clone().sub(dir.clone().multiplyScalar(side.dot(dir))).normalize();
      const nd = dir.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(away, Math.sin(tilt)).add(new Vector3(0, 0.22, 0)).normalize();
      grow(end, nd, depth + 1);
    }
  };
  grow(new Vector3(0, 0, 0), new Vector3(0, 1, 0), 0);

  const treeGeo = new CylinderGeometry(1, 1, 1, 6, 1).translate(0, 0.5, 0);
  const depthAttr = new Float32Array(branches.length);
  const treeMat = new MeshBasicMaterial({ color: 0xffffff });
  const reveal = { value: 0 };
  patch(treeMat, {
    uniforms: { uReveal: reveal },
    pars: 'attribute float aDepth; uniform float uReveal;',
    begin: 'transformed.y *= clamp(uReveal * 7.5 - aDepth, 0.0, 1.0); transformed.xz *= 1.0;',
  });
  const tree = new InstancedMesh(treeGeo, treeMat, branches.length);
  const q = dummy.quaternion;
  const cA = col(0xffc857), cB = col(0x2de2e6), cC = col(0xff3d81);
  branches.forEach((b, i) => {
    dummy.position.copy(b.start);
    q.setFromUnitVectors(new Vector3(0, 1, 0), b.dir);
    dummy.scale.set(b.rad, b.len, b.rad);
    dummy.updateMatrix();
    tree.setMatrixAt(i, dummy.matrix);
    const t = b.depth / 6;
    tree.setColorAt(i, t < 0.5 ? cA.clone().lerp(cB, t * 2) : cB.clone().lerp(cC, t * 2 - 1));
    depthAttr[i] = b.depth;
  });
  treeGeo.setAttribute('aDepth', new InstancedBufferAttribute(depthAttr, 1));
  tree.frustumCulled = false;
  g.add(tree);

  function update(S) {
    reveal.value = sstep(2.3, 2.95, S);
  }

  const pos = poly([
    [0, 0, 40, 0], [0.2, 6, 32, 22], [0.4, 12, 16, 42], [0.5, 12, 12, 44], [0.6, 12, 11, 30],
    [0.75, 12, 16, -4], [0.9, 13, 28, -34], [1, 14, 36, -46],
  ]);
  const look = poly([
    [0, 0, 0, -4], [0.2, 2, 10, 0], [0.4, 8, 12, 10], [0.5, 12, 12, 20], [0.75, 12, 16, -30], [1, 14, 30, -90],
  ]);
  return {
    group: g, update, accent: '#2de2e6',
    fog: { color: 0x050b1f, near: 30, far: 240 },
    cam: (f) => ({ pos: pos(f), look: look(f) }),
  };
}

/* ------------------------------------------------------------------ 3: Go (value landscape) */
export const BASE_Y = -28;
export const terrainH = (x, z) =>
  8 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.04) +
  4.5 * Math.sin(Math.hypot(x, z + 100) * 0.07) +
  2 * Math.sin(x * 0.16) * Math.sin(z * 0.14);

export function envGo() {
  const g = new Group();

  const terrainMat = new ShaderMaterial({
    fog: true,
    uniforms: UniformsUtils.merge([UniformsLib.fog, {}]),
    vertexShader: /* glsl */ `
      varying vec3 vP; varying float vH;
      #include <fog_pars_vertex>
      float terrain(vec2 p) {
        return 8.0 * sin(p.x * 0.045 + 1.3) * cos(p.y * 0.04)
             + 4.5 * sin(length(vec2(p.x, p.y + 100.0)) * 0.07)
             + 2.0 * sin(p.x * 0.16) * sin(p.y * 0.14);
      }
      void main() {
        vec3 p = position;
        float h = terrain(p.xz);
        p.y = ${BASE_Y.toFixed(1)} + h;
        vP = p; vH = h;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP; varying float vH;
      #include <fog_pars_fragment>
      vec3 ramp(float t) {
        vec3 a = vec3(0.10, 0.17, 1.0);
        vec3 b = vec3(0.0, 0.96, 0.63);
        vec3 c = vec3(1.0, 0.30, 0.55);
        vec3 d = vec3(1.0, 0.9, 0.4);
        return t < 0.5 ? mix(a, b, t * 2.0) : (t < 0.8 ? mix(b, c, (t - 0.5) / 0.3) : mix(c, d, (t - 0.8) / 0.2));
      }
      void main() {
        vec2 c = vP.xz / 6.0;
        vec2 g = abs(fract(c - 0.5) - 0.5) / max(fwidth(c), vec2(1e-5));
        float grid = 1.0 - min(min(g.x, g.y), 1.0);
        float hc = vH * 0.3;
        float contour = 1.0 - min(abs(fract(hc - 0.5) - 0.5) / max(fwidth(hc), 1e-5), 1.0);
        float t = clamp((vH + 14.0) / 28.0, 0.0, 1.0);
        vec3 col = ramp(t);
        vec3 c3 = col * 0.12 + col * (grid * 1.5 + contour * 0.45);
        gl_FragColor = vec4(c3, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    side: DoubleSide,
  });
  const terrain = new Mesh(new PlaneGeometry(240, 200, 160, 134).rotateX(-Math.PI / 2).translate(0, 0, -110), terrainMat);
  terrain.frustumCulled = false;
  g.add(terrain);

  // stones sit on the board intersections and "grow" as the self-play begins
  const r = rng(23);
  const spots = [];
  for (let i = 0; i < 19; i++) {
    for (let k = 0; k < 19; k++) {
      if (r() < 0.45) spots.push([(i - 9) * 6, -60 - k * 6, r() < 0.5]);
    }
  }
  const grow = { value: 0 };
  const stoneGeo = new SphereGeometry(1.5, 18, 12);
  const mk = (color, emissive) => {
    const m = new MeshLambertMaterial({ color, emissive });
    return patch(m, {
      uniforms: { uGrow: grow },
      pars: 'uniform float uGrow;',
      begin: `float hs = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
              transformed *= clamp((uGrow * 1.4 - hs * 0.9) * 3.0, 0.0, 1.0);`,
    });
  };
  const whites = spots.filter((s) => s[2]);
  const blacks = spots.filter((s) => !s[2]);
  const W = new InstancedMesh(stoneGeo, mk(0xe9e4ff, 0x6a2a5a), whites.length);
  const B = new InstancedMesh(stoneGeo, mk(0x1b1636, 0x0b5c7a), blacks.length);
  const place = (mesh, list) => list.forEach(([x, z], i) => {
    dummy.position.set(x, BASE_Y + terrainH(x, z) + 1.5, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  place(W, whites); place(B, blacks);
  W.frustumCulled = false; B.frustumCulled = false;
  g.add(W, B);

  function update(S) {
    grow.value = sstep(3.0, 3.7, S);
  }

  const posAt = (f) => {
    const z = -f * 150;
    const x = 4 * Math.sin(f * 3.2);
    return new Vector3(x, BASE_Y + terrainH(x, z) + 17, z);
  };
  return {
    group: g, update, accent: '#00f5a0',
    fog: { color: 0x021a1c, near: 25, far: 260 },
    // keep the camera above the ground at all times
    clamp: (p) => { p.y = Math.max(p.y, BASE_Y + terrainH(p.x, p.z) + 5); },
    cam: (f) => {
      const p = posAt(f);
      const a = posAt(f + 0.12);
      a.y -= 4;
      return { pos: p, look: a };
    },
  };
}
