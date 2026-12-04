// One particle system, nine scenes. All particle positions are computed on the
// GPU from per-particle random seeds, so the whole page is a single draw call.

export const vertexShader = /* glsl */ `
attribute vec4 aSeed;
attribute float aId;

uniform float uTime;
uniform float uPR;
uniform float uSize;
uniform float uMix;
uniform float uSA;
uniform float uSB;
uniform float uPA;
uniform float uPB;
uniform vec3 uPalA[3];
uniform vec3 uPalB[3];

varying vec3 vColor;
varying float vBright;

const float TAU = 6.28318530718;

float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453123); }
vec3 h3(float n) { return vec3(h1(n), h1(n + 17.31), h1(n + 41.77)); }

vec3 sdir(float u, float v) {
  float z = u * 2.0 - 1.0;
  float a = v * TAU;
  float r = sqrt(max(0.0, 1.0 - z * z));
  return vec3(r * cos(a), r * sin(a), z);
}

vec3 grad(vec3 a, vec3 b, vec3 c, float t) {
  t = clamp(t, 0.0, 1.0);
  return t < 0.5 ? mix(a, b, t * 2.0) : mix(b, c, t * 2.0 - 1.0);
}

// s: scene index, p: progress through the scene (0..1), sd: random seed,
// id: ordered particle index (0..1). Outputs position, palette tone, brightness.
void shape(float s, float p, vec4 sd, float id, out vec3 pos, out float tone, out float br) {
  br = 1.0;
  tone = sd.x;
  pos = vec3(0.0);

  if (s < 0.5) {
    // 0: title. A dim spiral galaxy that wakes into colour.
    float r = pow(sd.x, 0.6) * 6.5;
    float arm = floor(sd.y * 3.0);
    float ang = r * 0.75 + arm * TAU / 3.0 + (sd.z - 0.5) * 0.9 / (0.4 + r * 0.3);
    pos = vec3(cos(ang) * r, (sd.w - 0.5) * 0.5 * (1.2 - r / 8.0) + (sd.z - 0.5) * 0.2, sin(ang) * r);
    tone = r / 6.5;
    br = mix(0.3, 1.0, smoothstep(0.0, 0.8, p));

  } else if (s < 1.5) {
    // 1: human knowledge (fixed lattice) vs. compute (exponentially growing swarm)
    if (sd.w < 0.07) {
      vec3 g = sd.xyz * 5.0;
      pos = vec3(-2.6, 0.0, 0.0) + (floor(g) - 2.0) * 0.5 + (fract(g) - 0.5) * 0.12;
      tone = 0.02;
      br = 0.95;
    } else {
      float w = (sd.w - 0.07) / 0.93;
      float vis = 0.03 + 0.97 * pow(p, 1.4);
      float R = mix(0.35, 3.6, pow(p, 1.8));
      pos = vec3(2.4, 0.0, 0.0) + sdir(sd.y, sd.z) * R * pow(sd.x, 0.34);
      tone = 0.45 + 0.5 * sd.y;
      br = step(w, vis);
    }

  } else if (s < 2.5) {
    // 2: chess. A hand-built board is overrun by a branching search tree.
    float gx = floor(sd.x * 8.0);
    float gy = floor(sd.y * 8.0);
    vec3 board = vec3((gx + fract(sd.x * 8.0) - 4.0) * 0.85, -2.4 + (sd.z - 0.5) * 0.06, (gy + fract(sd.y * 8.0) - 4.0) * 0.85);
    float bt = mod(gx + gy, 2.0) * 0.5;
    float k = floor(id * 60.0);
    float tt = fract(id * 60.0);
    vec3 d = sdir(h1(k), h1(k + 9.0));
    d.y = abs(d.y) * 0.85 + 0.2;
    d = normalize(d);
    float seg = floor(tt * 4.0);
    vec3 tree = vec3(0.0, -2.3, 0.0) + d * tt * 7.0 + (h3(k * 7.0 + seg) - 0.5) * tt * 2.6;
    float m = smoothstep(0.3, 0.85, p);
    pos = mix(board, tree, m);
    tone = mix(bt, 0.55 + 0.45 * tt, m);
    br = mix(0.75, 1.0, m);

  } else if (s < 3.5) {
    // 3: Go. Board lines become a self-play value landscape.
    float bx = (sd.x - 0.5) * 10.8;
    float bz = (sd.y - 0.5) * 10.8;
    if (sd.w < 0.5) bx = (floor(sd.x * 19.0) - 9.0) * 0.6;
    else bz = (floor(sd.y * 19.0) - 9.0) * 0.6;
    float v = sin(bx * 0.7 + uTime * 0.5) * cos(bz * 0.6 - uTime * 0.4) * 0.5
            + 0.5 * sin(length(vec2(bx, bz)) * 0.9 - uTime * 0.7);
    float stone = step(0.985, sd.z);
    pos = vec3(bx, -1.2 + v * p * 1.9 + (sd.z - 0.5) * 0.05 + stone * 0.15, bz);
    tone = clamp(0.5 + 0.5 * v * (0.3 + p), 0.0, 1.0);
    br = 1.0 + stone * 1.5;

  } else if (s < 4.5) {
    // 4: speech. Hand-crafted wave rings dissolve into a statistical cloud.
    float k = floor(sd.x * 7.0);
    float f = fract(sd.x * 7.0);
    float ang = sd.y * TAU;
    float r = 1.1 + k * 0.62 + 0.22 * sin(ang * (3.0 + k) + uTime * 0.6) + (sd.z - 0.5) * 0.08;
    vec3 ring = vec3(cos(ang) * r, sin(ang) * r * 0.85, (k - 3.0) * 0.18);
    vec3 cloud = sdir(sd.z, sd.w) * pow(f, 0.6) * 4.8;
    cloud += 0.4 * vec3(sin(uTime * 0.5 + sd.y * 30.0), cos(uTime * 0.4 + sd.z * 20.0), sin(uTime * 0.3 + sd.w * 25.0));
    float m = smoothstep(0.25, 0.85, p);
    pos = mix(ring, cloud, m);
    tone = mix(k / 6.0, sd.y, m);

  } else if (s < 5.5) {
    // 5: vision. Hand-built edges and cylinders give way to convolution layers.
    vec3 hand;
    if (sd.w < 0.6) {
      float e = floor(sd.x * 12.0);
      float ax = mod(e, 3.0);
      float cb = floor(e / 3.0);
      float b0 = mod(cb, 2.0);
      float b1 = floor(cb / 2.0);
      float c = (sd.y * 2.0 - 1.0) * 1.6;
      float s0 = (b0 * 2.0 - 1.0) * 1.6;
      float s1 = (b1 * 2.0 - 1.0) * 1.6;
      vec3 q = ax < 0.5 ? vec3(c, s0, s1) : (ax < 1.5 ? vec3(s0, c, s1) : vec3(s0, s1, c));
      hand = q + vec3(-3.4, 0.0, 0.0);
    } else {
      float a = sd.y * TAU;
      float yy;
      if (sd.z < 0.5) yy = (sd.x < 0.5 ? -1.0 : 1.0) * 2.0;
      else { a = floor(sd.y * 8.0) / 8.0 * TAU; yy = (sd.x * 2.0 - 1.0) * 2.0; }
      hand = vec3(cos(a) * 1.4 + 3.4, yy, sin(a) * 1.4);
    }
    float L = floor(sd.z * 5.0);
    float n = 12.0 - 2.0 * L;
    vec3 conv = vec3(
      (floor(sd.x * n) / n + 0.5 / n - 0.5) * n * 0.45,
      (floor(sd.y * n) / n + 0.5 / n - 0.5) * n * 0.45,
      (L - 2.0) * 2.0);
    float m = smoothstep(0.3, 0.85, p);
    pos = mix(hand, conv, m);
    tone = mix(0.1 + 0.2 * sd.y, L / 4.0, m);

  } else if (s < 6.5) {
    // 6: the four observations. Knowledge plateaus; scaled computation breaks upward.
    float u = sd.x;
    float plateau = step(0.5, sd.y);
    float x = (u * 2.0 - 1.0) * 6.2;
    float yP = -2.6 + 4.2 * (1.0 - exp(-5.0 * u));
    float yS = -2.6 + 7.0 * (exp(3.4 * u) - 1.0) / (exp(3.4) - 1.0);
    pos = vec3(x, mix(yS, yP, plateau) + (sd.z - 0.5) * 0.1, (sd.w - 0.5) * 0.9);
    float vis = 1.0 - step(p * 1.02 + 0.02, u);
    br = vis * (1.0 + 1.6 * exp(-(p - u) * 25.0));
    tone = mix(0.92, 0.05, plateau);

  } else if (s < 7.5) {
    // 7: search and learning. Two strands that scale outward and merge.
    float t = sd.x;
    float strand = step(0.5, sd.y);
    float off = strand * mix(3.14159, 0.0, smoothstep(0.45, 1.0, p));
    float ang = t * 16.0 + off + uTime * 0.25;
    float r = 0.9 + 2.6 * p * t + (sd.z - 0.5) * 0.5 * (0.3 + p);
    pos = vec3(cos(ang) * r, (t * 2.0 - 1.0) * 5.2, sin(ang) * r);
    tone = mix(strand * 0.5 + 0.12, 0.75 + 0.25 * t, smoothstep(0.5, 1.0, p));

  } else {
    // 8: the swarm discovers structure we did not build in.
    float m = smoothstep(0.1, 0.85, p);
    float ph = sd.x * TAU;
    float cq = cos(7.0 * ph);
    vec3 knot = vec3((2.6 + 1.0 * cq) * cos(3.0 * ph), (2.6 + 1.0 * cq) * sin(3.0 * ph), 1.0 * sin(7.0 * ph));
    vec3 nz = (sd.yzw - 0.5) * mix(5.5, 0.16, m);
    pos = knot * mix(1.5, 1.0, m) + nz;
    tone = abs(fract(sd.x * 2.0 + uTime * 0.04) * 2.0 - 1.0);
  }
}

void main() {
  vec3 pa; float ta; float ba;
  shape(floor(uSA + 0.5), uPA, aSeed, aId, pa, ta, ba);

  vec3 pos = pa;
  float br = ba;
  vec3 col = grad(uPalA[0], uPalA[1], uPalA[2], ta);

  if (uMix > 0.001) {
    vec3 pb; float tb; float bb;
    shape(floor(uSB + 0.5), uPB, aSeed, aId, pb, tb, bb);
    pos = mix(pa, pb, uMix);
    br = mix(ba, bb, uMix);
    col = mix(col, grad(uPalB[0], uPalB[1], uPalB[2], tb), uMix);
  }

  vColor = col;
  vBright = br;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float jitter = 0.65 + 0.7 * h1(aId * 913.0);
  gl_PointSize = uSize * uPR * jitter / -mv.z;
  if (br < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const fragmentShader = /* glsl */ `
precision mediump float;
varying vec3 vColor;
varying float vBright;
uniform float uOpacity;

void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  a *= a;
  gl_FragColor = vec4(vColor * vBright, a * uOpacity);
}
`;
