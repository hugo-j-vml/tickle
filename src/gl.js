import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  BufferGeometry,
  BufferAttribute,
  ShaderMaterial,
  Points,
  Color,
  AdditiveBlending,
} from 'three';
import { vertexShader, fragmentShader } from './shaders.js';

// Three colours per scene (gradient stops used by the shader's `tone` value).
export const PALETTES = [
  ['#5b6cff', '#c04bff', '#ff5fa2'], // 0 title
  ['#ffb703', '#00e5ff', '#ff2e93'], // 1 knowledge vs compute
  ['#e9e6ff', '#6c5ce7', '#00d1ff'], // 2 chess
  ['#00f5a0', '#00b3ff', '#ff4d8d'], // 3 go
  ['#ff9f1c', '#ff3d81', '#6a5cff'], // 4 speech
  ['#2af598', '#009efd', '#ff6ec4'], // 5 vision
  ['#ffb703', '#ff3d81', '#00e5ff'], // 6 four observations
  ['#00e5ff', '#b967ff', '#ffe66d'], // 7 search + learning
  ['#ff6ec4', '#ffd166', '#06d6a0'], // 8 discovery
];

export function createGL(canvas, { count, maxDpr }) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x07060f, 1);

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);

  const seeds = new Float32Array(count * 4);
  const ids = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    seeds[i * 4] = Math.random();
    seeds[i * 4 + 1] = Math.random();
    seeds[i * 4 + 2] = Math.random();
    seeds[i * 4 + 3] = Math.random();
    ids[i] = i / count;
  }
  const geometry = new BufferGeometry();
  // `position` is unused by the shader but three.js needs it to size the draw call.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  geometry.setAttribute('aId', new BufferAttribute(ids, 1));

  const palUniform = () => [new Color(), new Color(), new Color()];
  const uniforms = {
    uTime: { value: 0 },
    uPR: { value: 1 },
    uSize: { value: 30 },
    uMix: { value: 0 },
    uSA: { value: 0 },
    uSB: { value: 0 },
    uPA: { value: 0 },
    uPB: { value: 0 },
    uOpacity: { value: 0.85 },
    uPalA: { value: palUniform() },
    uPalB: { value: palUniform() },
  };

  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
  });

  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  let quality = 1;
  let slowFrames = 0;
  let emaDt = 16;
  let lastPalA = -1;
  let lastPalB = -1;

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // pull the camera back on tall/narrow screens so the scene still fits
    const z = 15 + Math.max(0, 1 / camera.aspect - 1) * 6;
    camera.position.set(0, 3.2, Math.min(z, 28));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    uniforms.uPR.value = dpr;
    // keep sprite size constant relative to screen height
    uniforms.uSize.value = 46 * (h / 900) * (camera.aspect < 1 ? 1.15 : 1);
  }
  resize();

  function setPalette(target, index) {
    const p = PALETTES[index];
    for (let i = 0; i < 3; i++) target[i].set(p[i]);
  }

  // state: { time, sa, sb, pa, pb, mix, offX, offY, rotY }
  function frame(state, dtMs) {
    uniforms.uTime.value = state.time;
    uniforms.uSA.value = state.sa;
    uniforms.uSB.value = state.sb;
    uniforms.uPA.value = state.pa;
    uniforms.uPB.value = state.pb;
    uniforms.uMix.value = state.mix;
    if (state.sa !== lastPalA) { setPalette(uniforms.uPalA.value, state.sa); lastPalA = state.sa; }
    if (state.sb !== lastPalB) { setPalette(uniforms.uPalB.value, state.sb); lastPalB = state.sb; }
    points.position.set(state.offX, state.offY, 0);
    points.rotation.y = state.rotY;
    renderer.render(scene, camera);

    // Adaptive quality: if frames stay slow, draw fewer particles, then lower resolution.
    emaDt += (dtMs - emaDt) * 0.05;
    if (emaDt > 26) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 2);
    if (slowFrames > 90) {
      slowFrames = 0;
      emaDt = 16;
      if (quality > 0.4) {
        quality = Math.max(0.4, quality * 0.75);
        geometry.setDrawRange(0, Math.floor(count * quality));
      } else if (dpr > 1) {
        dpr = Math.max(1, dpr - 0.5);
        resize();
      }
    }
  }

  return { frame, resize, dispose: () => { geometry.dispose(); material.dispose(); renderer.dispose(); } };
}
