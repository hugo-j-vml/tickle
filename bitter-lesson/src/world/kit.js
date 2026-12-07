// Shared helpers: materials, math, small geometry builders.
import {
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Color,
  DoubleSide,
  Vector3,
  Quaternion,
  Object3D,
  InstancedMesh,
  CylinderGeometry,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace,
  BoxGeometry,
} from 'three';

export const TIME = { value: 0 }; // shared time uniform, updated once per frame

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Piecewise-linear path through [f, x, y, z] entries, f in 0..1.
export function poly(list) {
  return (f) => {
    f = clamp(f);
    let i = 0;
    while (i < list.length - 2 && f > list[i + 1][0]) i++;
    const a = list[i];
    const b = list[i + 1];
    const t = clamp((f - a[0]) / (b[0] - a[0]));
    return new Vector3(lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t));
  };
}

// Deterministic pseudo-random so the world is identical on every load.
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dummy = new Object3D();
const UP = new Vector3(0, 1, 0);

/** Set an instance matrix for a unit cylinder (height 1, centred) joining a to b. */
export function setBeam(mesh, i, a, b, radius) {
  const dir = new Vector3().subVectors(b, a);
  const len = dir.length();
  dummy.position.copy(a).add(b).multiplyScalar(0.5);
  dummy.quaternion.setFromUnitVectors(UP, dir.normalize());
  dummy.scale.set(radius, len, radius);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

/** Many thin glowing beams in one draw call. segments: [[Vector3, Vector3], ...] */
export function beams(segments, radius, color) {
  const geo = new CylinderGeometry(1, 1, 1, 6, 1);
  const mesh = new InstancedMesh(geo, new MeshBasicMaterial({ color }), segments.length);
  segments.forEach(([a, b], i) => setBeam(mesh, i, a, b, radius));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

export const FOG_V = '#include <fog_pars_vertex>';
export const FOG_F = '#include <fog_pars_fragment>';

export function shaderMat(uniforms, vertexShader, fragmentShader, extra = {}) {
  const m = new ShaderMaterial({
    fog: true,
    uniforms: UniformsUtils.merge([UniformsLib.fog, uniforms]),
    vertexShader,
    fragmentShader,
    ...extra,
  });
  m.uniforms.uTime = TIME;
  return m;
}

export const END_F = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
`;

/** Dark box with glowing edges. Edge colour comes from instanceColor. */
export function neonBox({ fill = 0x0a0820, width = 0.06, glow = 1.2, pulse = 0 } = {}) {
  return shaderMat(
    {
      uFill: { value: new Color(fill) },
      uWidth: { value: width },
      uGlow: { value: glow },
      uPulse: { value: pulse },
    },
    /* glsl */ `
    uniform float uTime; uniform float uPulse;
    varying vec2 vUv; varying vec3 vCol;
    ${FOG_V}
    void main() {
      vUv = uv;
      vCol = vec3(1.0);
      vec4 mvPosition = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #endif
        float h = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float pl = 0.3 + 0.7 * (0.5 + 0.5 * sin(uTime * 2.0 + h * 6.2831));
        vCol *= mix(1.0, pl, uPulse);
        mvPosition = instanceMatrix * mvPosition;
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
    /* glsl */ `
    uniform vec3 uFill; uniform float uWidth; uniform float uGlow;
    varying vec2 vUv; varying vec3 vCol;
    ${FOG_F}
    void main() {
      float e = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      float line = smoothstep(uWidth, 0.0, e);
      vec3 c = uFill + vCol * (line * uGlow + 0.05);
      gl_FragColor = vec4(c, 1.0);
      ${END_F}
    }`,
  );
}

/** Glowing grid on a surface with uv coordinates (planes, cylinders). */
export function gridMat({ color = 0x7a6cff, bg = 0x090722, repeat = [10, 10], axes = [1, 1], glow = 1.0, pulse = 0 } = {}) {
  return shaderMat(
    {
      uColor: { value: new Color(color) },
      uBg: { value: new Color(bg) },
      uRepeat: { value: [repeat[0], repeat[1]] },
      uAxes: { value: [axes[0], axes[1]] },
      uGlow: { value: glow },
      uPulse: { value: pulse },
    },
    /* glsl */ `
    varying vec2 vUv;
    ${FOG_V}
    void main() {
      vUv = uv;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
    /* glsl */ `
    uniform vec3 uColor; uniform vec3 uBg; uniform vec2 uRepeat; uniform vec2 uAxes;
    uniform float uGlow; uniform float uPulse; uniform float uTime;
    varying vec2 vUv;
    ${FOG_F}
    void main() {
      vec2 c = vUv * uRepeat;
      vec2 g = abs(fract(c - 0.5) - 0.5) / max(fwidth(c), vec2(1e-5));
      float l = min(uAxes.x > 0.5 ? g.x : 99.0, uAxes.y > 0.5 ? g.y : 99.0);
      float a = 1.0 - min(l, 1.0);
      float pl = 1.0 + uPulse * 0.8 * sin(uTime * 3.0 + vUv.y * 30.0);
      vec3 col = uBg + uColor * (a * uGlow * pl + 0.03 + 0.05 * vUv.y);
      gl_FragColor = vec4(col, 1.0);
      ${END_F}
    }`,
    { side: DoubleSide },
  );
}

/** Patch a built-in material's vertex shader. `uniforms` are added; strings are injected. */
export function patch(mat, { uniforms = {}, pars = '', begin = '', color = '' }) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = TIME;
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\n' + pars)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + begin)
      .replace('#include <color_vertex>', '#include <color_vertex>\n' + color);
  };
  return mat;
}

export const quat = new Quaternion();

/** Draw onto a canvas and use it as a texture. */
export function tex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A box geometry already moved to (x,y,z), handy for merging furniture. */
export const bx = (w, h, d, x = 0, y = 0, z = 0) => new BoxGeometry(w, h, d).translate(x, y, z);
