import {
  WebGLRenderer, Scene, PerspectiveCamera, Fog, Color, Vector3,
  AmbientLight, DirectionalLight,
} from 'three';
import { TIME, clamp, lerp, sstep } from './kit.js';
import { envChess, envGo } from './envsA.js';
import { envVision, envCoaster } from './envsB.js';
import { envClassroom, envMoore, envLibrary } from './envsC.js';
import { envBabel, envOcean, envShoal } from './envsD.js';

const STEPS = 10; // camera keyframes per section

export function createWorld(canvas, { isMobile, reduceMotion }) {
  const renderer = new WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
  const scene = new Scene();
  scene.fog = new Fog(0x000000, 10, 100);
  const camera = new PerspectiveCamera(62, 1, 0.1, 700);

  scene.add(new AmbientLight(0xffffff, 1.5));
  const key = new DirectionalLight(0xffffff, 2.0);
  key.position.set(0.5, 1, 0.7);
  const rim = new DirectionalLight(0x88aaff, 1.6);
  rim.position.set(-0.7, 0.2, -0.6);
  scene.add(key, rim);

  const envs = [envClassroom(), envMoore(), envLibrary(), envChess(), envGo(), envBabel(), envVision(), envCoaster(), envOcean(), envShoal()];
  const N = envs.length;

  // Chain the environments: each one starts where the previous one's camera path ends.
  const anchor = new Vector3();
  envs.forEach((e, i) => {
    e.anchor = anchor.clone();
    e.group.position.copy(e.anchor);
    scene.add(e.group);
    if (i < N - 1) anchor.add(e.cam(1).pos).sub(envs[i + 1].cam(0).pos);
  });

  // Camera keyframes sampled from every environment's path, joined by a spline.
  const T = [], P = [], L = [];
  envs.forEach((e, i) => {
    for (let k = 0; k < STEPS; k++) {
      const c = e.cam(k / STEPS);
      T.push(i + k / STEPS);
      P.push(c.pos.clone().add(e.anchor));
      L.push(c.look.clone().add(e.anchor));
    }
  });
  {
    const e = envs[N - 1];
    const c = e.cam(1);
    T.push(N);
    P.push(c.pos.clone().add(e.anchor));
    L.push(c.look.clone().add(e.anchor));
  }

  // Non-uniform Catmull-Rom (Barry-Goldman) so the path is smooth through every keyframe.
  const out = new Vector3();
  const lv = (a, b, t) => new Vector3().lerpVectors(a, b, t);
  function spline(arr, S) {
    const n = T.length;
    const j = Math.min(n - 2, Math.max(0, Math.floor(S * STEPS)));
    const i1 = j, i2 = j + 1;
    let p0, t0, p3, t3;
    if (j === 0) { p0 = arr[1].clone().multiplyScalar(-1).addScaledVector(arr[0], 2); t0 = T[0] - (T[1] - T[0]); }
    else { p0 = arr[j - 1]; t0 = T[j - 1]; }
    if (j + 2 >= n) { p3 = arr[n - 1].clone().multiplyScalar(2).sub(arr[n - 2]); t3 = T[n - 1] + (T[n - 1] - T[n - 2]); }
    else { p3 = arr[j + 2]; t3 = T[j + 2]; }
    const p1 = arr[i1], p2 = arr[i2], t1 = T[i1], t2 = T[i2];
    const t = clamp(S, t1, t2);
    const A1 = lv(p0, p1, (t - t0) / (t1 - t0));
    const A2 = lv(p1, p2, (t - t1) / (t2 - t1));
    const A3 = lv(p2, p3, (t - t2) / (t3 - t2));
    const B1 = lv(A1, A2, (t - t0) / (t2 - t0));
    const B2 = lv(A2, A3, (t - t1) / (t3 - t1));
    return out.lerpVectors(B1, B2, (t - t1) / (t2 - t1)).clone();
  }

  const fogColA = new Color(), fogColB = new Color();
  const up = new Vector3(), fall = new Vector3();
  const camLocal = new Vector3();
  let dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
  let slow = 0, ema = 16;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  function render(S, time, dtMs) {
    TIME.value = time;
    S = clamp(S, 0, N);

    // camera
    const pos = spline(P, S);
    const look = spline(L, S);
    const idx = Math.min(N - 1, Math.floor(S));
    const env = envs[idx];
    if (env.clamp && S >= idx && S <= idx + 1) {
      const lp = pos.clone().sub(env.anchor);
      env.clamp(lp);
      pos.copy(lp.add(env.anchor));
    }
    const dir = look.clone().sub(pos).normalize();
    const falling = sstep(0.55, 0.92, -dir.y);
    up.set(0, 1, 0);
    if (falling > 0) {
      const roll = reduceMotion ? 0 : S * 1.6;
      fall.set(Math.sin(roll), 0, -Math.cos(roll));
      up.lerp(fall, falling).normalize();
    }
    camera.up.copy(up);
    camera.position.copy(pos);
    camera.lookAt(look);
    const portrait = camera.aspect < 1;
    camera.fov = (portrait ? 74 : 62) + falling * 18 + sstep(7.7, 7.95, S) * (1 - sstep(7.97, 8.06, S)) * 14;
    camera.updateProjectionMatrix();

    // fog / sky: cross-fade between neighbouring environments, thicken at the seam
    const seam = Math.round(S);
    const a = clamp(seam - 1, 0, N - 1), b = clamp(seam, 0, N - 1);
    const blend = sstep(-0.12, 0.12, S - seam);
    const ea = envs[a].fog, eb = envs[b].fog;
    const bump = seam >= 1 && seam <= N - 1 ? 1 - sstep(0, 0.13, Math.abs(S - seam)) : 0;
    fogColA.set(ea.color); fogColB.set(eb.color);
    scene.fog.color.copy(fogColA).lerp(fogColB, blend);
    scene.fog.near = lerp(lerp(ea.near, eb.near, blend), 1, bump * 0.9);
    scene.fog.far = lerp(lerp(ea.far, eb.far, blend), 28, bump);
    renderer.setClearColor(scene.fog.color, 1);

    camLocal.copy(pos);
    envs.forEach((e, i) => {
      const vis = S > i - 0.06 && S < i + 1.06;
      e.group.visible = vis;
      if (vis) e.update(S, time, camLocal.copy(pos).sub(e.anchor));
    });

    renderer.render(scene, camera);

    // adaptive resolution
    ema += (dtMs - ema) * 0.05;
    slow = ema > 27 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 90 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; ema = 16; resize(); }
  }

  return { render, resize, accent: (i) => envs[clamp(i, 0, N - 1)].accent };
}
