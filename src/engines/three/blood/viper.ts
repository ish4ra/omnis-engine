// Thumbnail picture: a Russell's viper striking, sculpted from distance functions.
// Head space: +x is the snout, +y up, z across. The mouth closes along y = 0.
import * as THREE from 'three';
import { cellGeometry } from './cells.ts';
import { bar, blend, carve, egg, pipe, sculpt, type Shape } from './implicit.ts';
import { clamp, fbm, lerp, noise3, smooth, stream } from './noise.ts';
import { dots, makeLook, organic, type Look } from './organic.ts';
import { makeLens, type World } from './world.ts';

const HINGE = [-1.05, -0.08] as const;
/** How far the skull lifts and the jaw drops, in radians. */
const LIFT = 0.5;
const DROP = -0.72;

/** Half the width of the mouth at x, for both lips. */
const lipWidth = (x: number) => {
  const t = clamp((x + 1) / 2.78);
  return (1 - 0.38 * t) * Math.sqrt(Math.max(0, 1 - t ** 6));
};
const turn = (x: number, y: number, a: number): [number, number] => {
  const [c, s, dx, dy] = [Math.cos(a), Math.sin(a), x - HINGE[0], y - HINGE[1]];
  return [HINGE[0] + dx * c + dy * s, HINGE[1] - dx * s + dy * c];
};
const LIPS = [0, 0.2, 0.4, 0.58, 0.72, 0.83, 0.91, 0.96, 0.99, 1].map((t) => { const x = -1 + 2.78 * t; return [x, lipWidth(x)] as const; });

const skull: Shape = (x, y, zz) => {
  const z = Math.abs(zz);
  let d = egg(x + 0.35, y - 0.42, z, 1.3, 0.58, 0.88);
  // Venom glands fill the back of the jaw and give the head its arrow shape.
  d = blend(d, egg(x + 0.86, y - 0.3, z - 0.72, 0.82, 0.46, 0.5), 0.35);
  d = blend(d, egg(x - 0.8, y - 0.34, z, 0.95, 0.4, 0.6), 0.3);
  d = blend(d, egg(x - 1.38, y - 0.32, z, 0.44, 0.37, 0.46), 0.25);
  d = blend(d, bar(x, y, z, [0.2, 0.79, 0.62], [1.0, 0.64, 0.53], 0.165, 0.11), 0.08);
  d = blend(d, bar(x, y, z, [0.92, 0.66, 0.44], [1.58, 0.55, 0.26], 0.09, 0.07), 0.14);
  d = blend(d, pipe(x, y, z, LIPS.map(([a, w]) => [a, 0.1, w - 0.03]), LIPS.map(() => 0.125)), 0.16);
  // The mouth side: cut flat, then hollowed into a palate.
  d = carve(d, y > 0.3 ? 9 : y + 0.0, 0.1);
  d = carve(d, egg(x - 0.25, y + 0.12, z, 1.45, 0.36, 0.6), 0.14);
  d = blend(d, bar(x, y, z, [-0.7, 0.16, 0.2], [0.75, 0.14, 0.16], 0.07, 0.05), 0.1);
  d = carve(d, egg(x - 0.6, y - 0.47, z - 0.72, 0.25, 0.21, 0.2), 0.08);
  d = carve(d, egg(x - 1.48, y - 0.37, z - 0.44, 0.13, 0.105, 0.14), 0.06);
  return d;
};
const jaw: Shape = (x, y, zz) => {
  const z = Math.abs(zz);
  let d = pipe(x, y, z, LIPS.map(([a, w]) => [a * 0.97 - 0.02, -0.13, Math.max(0, w * 0.93 - 0.05)]), LIPS.map(([a]) => lerp(0.19, 0.135, clamp((a + 1) / 2.7))));
  d = blend(d, egg(x - 0.1, y + 0.24, z, 1.5, 0.2, 0.74), 0.2);
  d = carve(d, egg(x - 0.3, y - 0.02, z, 1.4, 0.24, 0.6), 0.12);
  // The windpipe runs along the floor of the mouth.
  return blend(d, bar(x, y, z, [-0.6, -0.14, 0], [0.4, -0.1, 0], 0.17, 0.12), 0.1);
};
const SPINE = new THREE.CatmullRomCurve3([[-0.7, 0.12, 0], [-1.45, 0.24, 0.05], [-2.15, 0.52, 0.32], [-2.75, 1.06, 0.62], [-3.3, 1.78, 0.72], [-4.0, 2.5, 0.6], [-5.0, 3.0, 0.3]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
const BONES = Array.from({ length: 37 }, (_, i) => SPINE.getPoint(i / 36).toArray());
const GIRTH = BONES.map((_, i) => lerp(0.54, 0.86, smooth(0.12, 0.8, i / 36)));
const neck: Shape = (x, y, z) => pipe(x, y, z, BONES, GIRTH);

/** The web of skin stretched at each corner of the mouth. */
const WEB = [-0.95, -0.82, -0.68, -0.54, -0.4].map((x, i) => {
  const [ax, ay] = turn(x, 0.1, -LIFT);
  const [bx, by] = turn(x, -0.1, -DROP);
  const w = lipWidth(x) - 0.07 - i * 0.012;
  return { a: [ax, ay, w], b: [bx, by, w - 0.05], r: 0.085 - i * 0.009 };
});

const head: Shape = (x, y, z) => {
  const [ux, uy] = turn(x, y, LIFT);
  const [lx, ly] = turn(x, y, DROP);
  let d = blend(skull(ux, uy, z), x < 0.2 ? neck(x, y, z) : 9, 0.3);
  d = blend(d, jaw(lx, ly, z), 0.12);
  if (x > -1.4 && x < 0.8) for (const w of WEB) d = blend(d, bar(x, y, Math.abs(z), w.a, w.b, w.r, w.r), 0.16);
  // The throat runs back into the dark.
  d = carve(d, bar(x, y, z, [-0.1, -0.12, 0], [-1.5, 0.08, 0], 0.4, 0.18), 0.2);
  return d;
};


// ---------- skin ----------
const f3 = (n: number) => n.toFixed(4);
/** Scales, markings and the wet mouth, all worked out from the position on the head. */
const SKIN_HEAD = /* glsl */ `
  varying vec4 vSkin; // skull, jaw, distance along the spine, angle round it
  varying float vMouth;
  vec2 turnTo(vec2 p, float a) { vec2 d = p - vec2(${f3(HINGE[0])}, ${f3(HINGE[1])}); return vec2(${f3(HINGE[0])}, ${f3(HINGE[1])}) + vec2(d.x * cos(a) + d.y * sin(a), d.y * cos(a) - d.x * sin(a)); }
  vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i).x, hash3(i + vec3(1,0,0)).x, f.x), mix(hash3(i + vec3(0,1,0)).x, hash3(i + vec3(1,1,0)).x, f.x), f.y),
               mix(mix(hash3(i + vec3(0,0,1)).x, hash3(i + vec3(1,0,1)).x, f.x), mix(hash3(i + vec3(0,1,1)).x, hash3(i + vec3(1,1,1)).x, f.x), f.y), f.z);
  }
  float cloudy(vec3 p) { return vnoise(p) * 0.55 + vnoise(p * 2.1 + 7.0) * 0.3 + vnoise(p * 4.3 + 3.0) * 0.15; }
  // Small, uneven, keeled scales: this snake has no large plates on its head. x height, y shade, z edge.
  vec3 headScales(vec3 p) {
    vec3 q = p * vec3(7.4, 10.6, 10.6), c = floor(q);
    float d1 = 9.0, d2 = 9.0; vec3 near = vec3(0.0), id = vec3(0.0);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
      vec3 g = c + vec3(float(i), float(j), float(k));
      vec3 o = g + 0.18 + 0.64 * hash3(g) - q;
      float d = length(o);
      if (d < d1) { d2 = d1; d1 = d; near = o; id = g; } else if (d < d2) d2 = d;
    }
    float edge = smoothstep(0.0, 0.34, d2 - d1);
    float keel = exp(-pow(length(near.yz) / 0.15, 2.0)) * smoothstep(0.75, 0.1, abs(near.x));
    return vec3(edge * (0.62 + 0.75 * near.x) + keel * 0.6, hash3(id + 5.0).x, edge);
  }
  // Rows of overlapping scales down the neck, each with a raised keel.
  vec3 neckScales(vec2 p) {
    vec3 best = vec3(0.0); float top = -1.0;
    vec2 q = p * vec2(6.2, 7.6);
    float row = floor(q.x);
    for (int i = -1; i <= 2; i++) {
      float r = row + float(i), side = 0.5 * mod(r, 2.0);
      float n = floor(q.y - side + 0.5);
      vec2 o = vec2(q.x - r, q.y - side - n);
      float len = o.x / 1.75;
      if (len < 0.0 || len > 1.0) continue;
      float wide = 0.6 * sqrt(max(0.0, 1.0 - pow(abs(len - 0.35) / 0.65, 2.4)));
      float e = wide - abs(o.y);
      if (e <= 0.0) continue;
      // The snout side lies on top: later rows tuck underneath.
      float rank = 10.0 - float(i);
      if (rank > top) { top = rank; float edge = smoothstep(0.0, 0.16, e) * smoothstep(1.0, 0.84, len);
        best = vec3(edge * (0.45 + 0.55 * len) + 0.45 * exp(-pow(o.y / 0.09, 2.0)) * smoothstep(0.0, 0.3, len) * smoothstep(1.0, 0.75, len), hash3(vec3(r, n, 2.0)).x, edge); }
    }
    return best;
  }
  vec3 bumped(vec3 n, vec3 P, float h) {
    vec3 sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    // Never tips further than a steep scale, so a seam cannot flash black.
    float steep = length(g) / max(1e-9, abs(det));
    return normalize(abs(det) * n - g * min(1.0, 1.4 / max(1e-4, steep)));
  }`;
const SKIN_BODY = /* glsl */ `
  vec3 up = vec3(turnTo(vLocal.xy, ${f3(LIFT)}), vLocal.z);
  vec3 lo = vec3(turnTo(vLocal.xy, ${f3(DROP)}), vLocal.z);
  float az = abs(vLocal.z);
  float isJaw = smoothstep(0.1, 0.9, vSkin.y), isNeck = smoothstep(0.75, 1.15, vSkin.z);
  vec3 q = mix(up, lo, step(0.5, vSkin.y));
  float grain = cloudy(vLocal * 3.0);
  // ---- markings ----
  vec3 tan_ = vec3(0.43, 0.262, 0.125), dark = vec3(0.115, 0.045, 0.02), cream = vec3(0.80, 0.64, 0.42), ring = vec3(0.022, 0.012, 0.01);
  vec3 c = tan_ * (0.72 + 0.6 * grain);
  float ragged = (cloudy(vLocal * 6.0) - 0.5) * 0.1;
  float vee = up.x > 1.62 ? 9.0 : az - (0.10 + (1.55 - up.x) * 0.235) + ragged * 0.6;
  float onTop = smoothstep(0.42, 0.62, up.y);
  c = mix(c, dark * 1.7, onTop * smoothstep(0.03, -0.08, vee) * smoothstep(-1.5, -0.2, up.x) * 0.9);
  c = mix(c, cream, onTop * smoothstep(0.055, 0.03, abs(vee)));
  c = mix(c, ring, onTop * smoothstep(0.03, 0.0, abs(abs(vee) - 0.085)) * 0.85);
  // A dark bar from the eye back to the angle of the jaw, edged in cream.
  float streak = abs(up.y - (0.40 + (up.x - 0.55) * 0.16) + ragged) - 0.13 - 0.1 * smoothstep(0.4, -0.9, up.x);
  float behind = smoothstep(0.62, 0.42, up.x) * (1.0 - isJaw) * smoothstep(0.45, 0.62, az);
  c = mix(c, cream, behind * smoothstep(0.075, 0.05, streak));
  c = mix(c, dark, behind * smoothstep(0.02, -0.02, streak));
  // Pale lips, each plate smudged with brown.
  float lipUp = smoothstep(0.27, 0.19, up.y) * (1.0 - isJaw), lipLo = isJaw;
  float smudge = smoothstep(0.50, 0.66, cloudy(vec3(q.x * 4.6, q.y * 5.0, az * 4.6) + 2.0));
  vec3 lipC = mix(cream * (0.7 + 0.45 * grain), vec3(0.27, 0.13, 0.055), 0.85 * smudge);
  c = mix(c, lipC, max(lipUp, lipLo) * 0.92 * smoothstep(-1.15, -0.55, q.x + 0.4 * isJaw));
  // Three chains of dark ovals, ringed in black and edged in cream.
  float R = 0.75, along = vSkin.z, a = vSkin.w;
  for (int i = -1; i <= 1; i++) {
    float off = i == 0 ? 0.0 : 0.62;
    vec2 o = vec2(mod(along + off + 0.25, 1.3) - 0.65, (a - float(i) * 1.3) * R);
    float e = length(o / (i == 0 ? vec2(0.52, 0.36) : vec2(0.44, 0.31))) - 1.0 + ragged;
    c = mix(c, cream, isNeck * smoothstep(0.34, 0.24, e));
    c = mix(c, ring, isNeck * smoothstep(0.12, 0.06, e));
    c = mix(c, vec3(0.20, 0.072, 0.026) * (0.8 + 0.5 * grain), isNeck * smoothstep(-0.13, -0.2, e));
  }
  c = mix(c, cream * 0.9, isNeck * smoothstep(2.0, 2.4, abs(a)));
  // ---- relief ----
  // Skull and jaw each carry their own scales; at the hinge one fades into the other.
  vec3 hs = isJaw < 0.02 ? headScales(up) : isJaw > 0.98 ? headScales(lo) : mix(headScales(up), headScales(lo), isJaw), ns = neckScales(vec2(along, a * R));
  vec3 sc = mix(hs, ns, smoothstep(0.55, 0.95, vSkin.z) * (1.0 - isJaw));
  float phi = atan(az * 2.0, q.x + 0.15) * 5.6;
  float seam = abs(fract(phi) - 0.5) * 2.0;
  float bandY = isJaw > 0.5 ? smoothstep(-0.215, -0.185, lo.y) : smoothstep(0.185, 0.16, up.y);
  float rim = isJaw > 0.5 ? smoothstep(-0.2, -0.15, lo.y) : smoothstep(0.175, 0.13, up.y);
  float plate = smoothstep(1.0, 0.8, seam) * (0.3 + 0.7 * rim);
  sc = mix(sc, vec3(plate, hash3(vec3(floor(phi), 3.0, isJaw)).x, plate), bandY * (1.0 - isNeck) * smoothstep(-0.85, -0.6, q.x));
  c *= mix(0.22, 1.0, sc.z) * (0.62 + 0.7 * sc.y) * (0.6 + 0.55 * sc.x);
  c *= 1.0 - 0.6 * bandY * smoothstep(-0.85, -0.6, q.x) * smoothstep(0.35, 0.95, seam) * (0.35 + sc.y);
  // ---- the mouth ----
  float m = smoothstep(0.35, 0.6, vMouth);
  float veins = smoothstep(0.075, 0.0, abs(cloudy(vLocal * vec3(3.2, 5.0, 5.0) + 11.0) - 0.5));
  vec3 flesh = mix(vec3(0.70, 0.20, 0.19), vec3(0.88, 0.42, 0.36), grain) * (1.0 - 0.35 * veins * vec3(0.3, 1.0, 0.9));
  float inside = smoothstep(0.25, -1.0, vLocal.x);
  flesh *= mix(vec3(1.0), vec3(0.10, 0.012, 0.016), inside * inside * smoothstep(0.95, 0.5, az + 0.1));
  float folds = 0.034 * cloudy(vec3(vLocal.x * 1.6, mix(up.y, lo.y, isJaw) * 5.0, az * 8.0)) + 0.004 * vnoise(vLocal * 19.0);
  albedo = mix(c, flesh, m);
  deep = mix(c * vec3(0.55, 0.24, 0.16), flesh * vec3(0.95, 0.26, 0.22), m);
  n = bumped(n, vP, mix(sc.x * 0.04, folds, m));
  rough = mix(0.42 - 0.1 * sc.z, 0.13, m);
  gloss = mix(0.62, 1.15, m);
  // Creases keep their shadow; the nostril is a black hole.
  float nostril = 1.0 - smoothstep(0.09, 0.15, length((vec3(up.x, up.y, az) - vec3(1.49, 0.38, 0.40)) * vec3(1.0, 1.15, 0.8)));
  albedo *= 1.0 - 0.95 * nostril; deep *= 1.0 - 0.95 * nostril; gloss *= 1.0 - 0.8 * nostril;`;

/** Tells each point of the skin where on the snake it lies. */
function skinned(g: THREE.BufferGeometry) {
  const [pos, nor] = [g.getAttribute('position'), g.getAttribute('normal')];
  const [skin, mouth] = [new Float32Array(pos.count * 4), new Float32Array(pos.count)];
  const [p, t, up, side, d] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const N = 160;
  const line = Array.from({ length: N + 1 }, (_, i) => SPINE.getPoint(i / N));
  const far = line.map((_, i) => line.slice(1, i + 1).reduce((s, q, k) => s + q.distanceTo(line[k]!), 0));
  for (let i = 0; i < pos.count; i++) {
    p.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const [ux, uy] = turn(p.x, p.y, LIFT);
    const [lx, ly] = turn(p.x, p.y, DROP);
    const [a, b] = [skull(ux, uy, p.z), jaw(lx, ly, p.z)];
    let k = 0;
    if (p.x < 0.3) for (let j = 1; j <= N; j++) if (line[j]!.distanceToSquared(p) < line[k]!.distanceToSquared(p)) k = j;
    t.subVectors(line[Math.min(N, k + 1)]!, line[Math.max(0, k - 1)]!).normalize();
    side.set(-t.z, 0, t.x).normalize();
    up.crossVectors(side, t).normalize();
    if (up.y < 0) up.negate();
    d.subVectors(p, line[k]!);
    const round = Math.atan2(d.dot(side), d.dot(up));
    const own = p.x < 0.3 ? Math.min(a, b) - neck(p.x, p.y, p.z) : -9;
    // Skin that faces the middle of the gape is the lining of the mouth.
    const mx = clamp(p.x, -1.4, 1.2);
    d.set(mx - p.x, -0.12 * (mx + 1) - p.y, -p.z * 0.9).normalize();
    const facing = d.x * nor.getX(i) + d.y * nor.getY(i) + d.z * nor.getZ(i);
    const throat = bar(p.x, p.y, p.z, [-0.1, -0.12, 0], [-1.5, 0.08, 0], 0.46, 0.2) < 0.06 && facing > 0;
    const hidden = !throat && ((uy > 0.27 && b > 0.1) || (ly < -0.36 && a > 0.1) || p.x < -1.9);
    const held = uy < 0.32 && ly > -0.32 && p.x > -1.9 ? smooth(0, 0.05, Math.min(lipWidth(ux), lipWidth(lx)) - 0.09 - Math.abs(p.z)) : 0;
    mouth[i] = hidden ? 0 : Math.max(held, throat ? 1 : smooth(-0.12, 0.3, facing));
    skin.set([1, smooth(-0.16, 0.16, a - b) * (mouth[i]! > 0.4 ? 1 : smooth(0.12, -0.12, own)), lerp(Math.min(0.7, far[k]!), far[k]!, smooth(-0.1, 0.06, own)), round], i * 4);
  }
  g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4));
  g.setAttribute('aMouth', new THREE.BufferAttribute(mouth, 1));
  return g;
}

/** A tube whose width changes along it. uv.y runs from root to tip. */
function taper(points: number[][], width: (u: number) => number, flat = 1, along = 90, around = 36) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...(p as [number, number, number]))));
  const g = new THREE.TubeGeometry(curve, along, 1, around);
  const [pos, uv] = [g.getAttribute('position'), g.getAttribute('uv')];
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    curve.getPointAt(u, c);
    const w = width(u);
    pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * w, c.y + (pos.getY(i) - c.y) * w * flat, c.z + (pos.getZ(i) - c.z) * w);
    uv.setXY(i, uv.getY(i), u);
  }
  g.computeVertexNormals();
  return g;
}

const FANG = [[1.06, 0.16, 0], [1.2, -0.16, 0], [1.2, -0.62, 0], [1.02, -1.04, 0], [0.8, -1.36, 0]];
const fangWidth = (u: number) => 0.142 * (1 - u ** 2.1) ** 0.85 + 0.003;

export type ViperView = {
  /** Which way the head turns, in radians, and where it sits in the frame. */
  yaw: number; pitch: number; roll: number; x: number; y: number;
  away: number; fov: number;
  /** Height of the blood below. */
  pool: number;
};
/** TikTok needs the title lower and further left, so the head sits lower and smaller. */
export const VIPER_VIEWS: Record<'shorts' | 'tiktok', ViperView> = {
  shorts: { yaw: -2.35, pitch: 0.02, roll: 0, away: 14.7, fov: 30, x: 0.35, y: -0.84, pool: -3.5 },
  tiktok: { yaw: -2.35, pitch: 0.02, roll: 0, away: 16.4, fov: 30, x: 0.35, y: -0.95, pool: -3.55 },
};

export function buildViper(view: ViperView, step = 0.034): World {
  const look = makeLook();
  const camera = new THREE.PerspectiveCamera(view.fov, 1080 / 1920, 0.5, 120);
  const scene = new THREE.Scene();
  look.uFog.value.set('#02090B');
  look.uFogD.value = 0.012;
  look.uKeyFall.value = 0.002;
  look.uKeyCol.value.set(1, 0.9, 0.76).multiplyScalar(2.1);
  look.uFillCol.value.set(0.1, 0.24, 0.3);
  look.uBackCol.value.set(0.2, 0.78, 0.88).multiplyScalar(1.7);
  look.uEnvLow.value.set(0.05, 0.01, 0.012);
  look.uEnvHigh.value.set(0.1, 0.16, 0.18);
  look.uWaveCol.value.set(0.12, 1, 0.3);
  scene.background = new THREE.Color('#02090B');
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main() { float d = length((vUv - vec2(0.53, 0.49)) * vec2(1.3, 1.0)); gl_FragColor = vec4(mix(vec3(0.012, 0.115, 0.125), vec3(0.002, 0.011, 0.014), smoothstep(0.0, 0.17, d)), 1.0); }',
    }),
  );
  wall.position.z = -14;
  scene.add(wall);

  const snake = new THREE.Group();
  snake.rotation.set(view.roll, view.yaw, view.pitch, 'YXZ');
  snake.position.set(view.x, view.y, 0);
  scene.add(snake);
  const skin = organic(look, {
    color: '#fff', deep: '#fff', rough: 0.4, gloss: 0.7, through: 0.5,
    vertHead: 'attribute vec4 aSkin; attribute float aMouth; varying vec4 vSkin; varying float vMouth;',
    vertBody: 'vSkin = aSkin; vMouth = aMouth;',
    fragHead: SKIN_HEAD, fragBody: SKIN_BODY,
  });
  snake.add(new THREE.Mesh(skinned(sculpt(head, [-4.6, -2.3, -1.5], [2.0, 3.7, 1.8], step)), skin));

  // Everything fixed to the skull turns with it, and the same for the jaw.
  const hinged = (angle: number) => {
    const [out, inner] = [new THREE.Group(), new THREE.Group()];
    out.position.set(HINGE[0], HINGE[1], 0);
    out.rotation.z = angle;
    inner.position.set(-HINGE[0], -HINGE[1], 0);
    out.add(inner);
    snake.add(out);
    return inner;
  };
  const [upper, lower] = [hinged(LIFT), hinged(DROP)];

  const eye = organic(look, {
    color: '#fff', deep: '#7A2A04', rough: 0.05, gloss: 1.7, through: 0.4,
    fragHead: 'float grit(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }',
    fragBody: `vec2 e = vLocal.xy; float r = length(e);
      float a = atan(e.y, e.x);
      float rays = 0.5 + 0.5 * sin(a * 34.0 + 3.0 * sin(a * 9.0) + r * 8.0);
      vec3 iris = mix(vec3(0.95, 0.50, 0.05), vec3(0.42, 0.12, 0.015), smoothstep(0.3, 0.92, r)) * (0.65 + 0.5 * rays);
      iris *= 0.75 + 0.5 * grit(vec2(a * 26.0, r * 22.0));
      float slit = length(e / vec2(0.17, 0.82));
      iris = mix(vec3(1.0, 0.78, 0.22), iris, smoothstep(1.0, 1.45, slit));
      albedo = mix(vec3(0.004), iris, smoothstep(0.93, 1.03, slit)) * smoothstep(1.0, 0.86, r);
      albedo *= 1.0 - 0.75 * smoothstep(0.35, 0.95, e.y);
      deep = albedo * 0.6; glow = albedo * vec3(0.5, 0.36, 0.2);`,
  });
  for (const s of [-1, 1]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), eye);
    ball.scale.setScalar(0.2);
    ball.position.set(0.62, 0.46, s * 0.53);
    ball.rotation.set(-0.12 * s, (s < 0 ? Math.PI : 0) + s * 0.3, 0);
    upper.add(ball);
  }

  const venomGlow = { value: 1 };
  const ivory = organic(look, {
    color: '#FFF4DA', deep: '#E9A85C', rough: 0.08, gloss: 1.35, through: 0.9,
    fragHead: 'uniform float uVenom;', uniforms: { uVenom: venomGlow },
    fragBody: `albedo *= mix(vec3(0.86, 0.60, 0.38), vec3(1.0), smoothstep(0.2, 0.55, vUv.y)) * (0.95 + 0.05 * sin(vUv.y * 160.0));
      glow += vec3(0.16, 0.13, 0.08) * smoothstep(0.25, 0.6, vUv.y);
      glow += uVenom * vec3(0.05, 0.9, 0.25) * smoothstep(0.86, 1.0, vUv.y) * 0.5;`,
  });
  const gum = organic(look, {
    color: '#C8605A', deep: '#B82420', rough: 0.13, gloss: 1.2, through: 0.8, fragHead: SKIN_HEAD.replace(/varying[^;]+;/g, ''),
    fragBody: 'float g = cloudy(vLocal * vec3(4.0, 3.0, 9.0)); albedo *= 0.7 + 0.6 * g; albedo = mix(albedo, vec3(0.95, 0.62, 0.55), smoothstep(0.7, 1.0, vUv.y) * 0.6); n = bumped(n, vP, 0.03 * cloudy(vec3(vLocal.x * 14.0, vLocal.y * 3.0, vLocal.z * 14.0)));',
  });
  const tips: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const one = new THREE.Group();
    one.position.z = s * 0.33;
    one.rotation.x = s * -0.07;
    one.add(new THREE.Mesh(taper(FANG, fangWidth), ivory));
    // The soft sheath, pushed back in folds at the root.
    one.add(new THREE.Mesh(taper([[0.94, 0.3, 0], [1.1, 0.06, 0], [1.21, -0.2, 0], [1.225, -0.42, 0]], (u) => (0.25 - 0.085 * u) * (1 + 0.035 * Math.sin(u * 23)) * (u > 0.9 ? Math.sqrt(Math.max(0.02, 1 - ((u - 0.9) / 0.1) ** 2 * 0.55)) : 1), 1, 80, 40), gum));
    const tip = new THREE.Object3D();
    tip.position.set(0.8, -1.36, 0);
    one.add(tip);
    tips.push(tip);
    upper.add(one);
  }
  const tooth = taper([[0, 0, 0], [0.02, 0.07, 0], [-0.03, 0.17, 0]], (u) => 0.03 * (1 - u) ** 0.8 + 0.001, 1, 16, 10);
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const x = 0.2 + i * 0.19;
      const t = new THREE.Mesh(tooth, ivory);
      t.position.set(x, -0.1, s * (lipWidth(x) * 0.93 - 0.17));
      t.scale.setScalar(1 - i * 0.04);
      lower.add(t);
    }
  const tongueSkin = organic(look, { color: '#4A0A14', deep: '#9A0A1C', rough: 0.12, gloss: 1.3, through: 0.6 });
  const stem = [[-0.1, -0.3, 0], [0.35, -0.1, 0], [0.9, 0.06, 0.01], [1.5, 0.27, 0.02], [2.0, 0.34, 0.03]];
  lower.add(new THREE.Mesh(taper(stem, (u) => 0.082 - 0.02 * u, 0.6), tongueSkin));
  for (const s of [-1, 1]) lower.add(new THREE.Mesh(taper([[1.9, 0.33, 0.028], [2.18, 0.36, 0.03 + s * 0.05], [2.46, 0.46, 0.03 + s * 0.17], [2.66, 0.64, 0.03 + s * 0.24]], (u) => 0.055 * (1 - u) ** 0.7 + 0.002, 0.7), tongueSkin));

  snake.updateMatrixWorld(true);
  const [farTip, nearTip] = tips.map((t) => t.getWorldPosition(new THREE.Vector3())).sort((p, q) => p.z - q.z) as [THREE.Vector3, THREE.Vector3];

  // ---- venom ----
  const venom = organic(look, {
    color: '#04802A', deep: '#028A24', rough: 0.03, gloss: 1.7, through: 0.8,
    fragBody: `float face = max(0.0, dot(n, v)); glow = mix(vec3(0.02, 0.62, 0.09), vec3(0.0, 0.055, 0.012), pow(face, 0.8)) + vec3(0.08, 0.62, 0.06) * pow(max(0.0, dot(n, normalize(vec3(0.35, -0.75, 0.5)))), 3.0) * 0.8;`,
  });
  const drop = (p: THREE.Vector3, size: number, tail: number) => {
    // A round belly under a fine neck, as surface tension draws it.
    const line = Array.from({ length: 41 }, (_, i) => {
      const a = (i / 40) * Math.PI;
      const u = (1 - Math.cos(a)) / 2;
      return new THREE.Vector2(Math.max(1e-4, Math.sin(a) * (1 - 0.86 * smooth(0.42, 0.95, u))), (u < 0.5 ? -Math.cos(a) : -Math.cos(a) * lerp(1, tail, smooth(0.5, 1, u))));
    });
    const g = new THREE.LatheGeometry(line, 96);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, venom);
    m.scale.setScalar(size);
    m.position.copy(p);
    scene.add(m);
  };
  // The far fang hangs clear of the jaw, so the great drop falls from that one.
  drop(farTip.clone().add(new THREE.Vector3(0, -0.2, 0)), 0.14, 2.1);
  drop(nearTip.clone().add(new THREE.Vector3(0, -0.09, 0)), 0.07, 1.9);
  const fall = farTip.clone().add(new THREE.Vector3(0, -0.98, 0));
  drop(fall, 0.215, 2.5);
  drop(farTip.clone().add(new THREE.Vector3(0.01, -0.44, 0)), 0.034, 1.2);

  // ---- blood ----
  const hit = new THREE.Vector3(farTip.x + 0.25, view.pool, farTip.z + 0.6);
  scene.add(new THREE.Mesh(poolGeometry(hit), organic(look, {
    color: '#fff', deep: '#fff', toned: true, rough: 0.06, gloss: 1.5, through: 1, transparent: true, params: { depthWrite: true },
    uniforms: { uHit: { value: hit } }, fragHead: 'uniform vec3 uHit;',
    fragBody: `gloss *= smoothstep(-7.0, 0.0, vP.z); alpha = smoothstep(-6.5, -0.5, vP.z); float far_ = distance(vP.xz, uHit.xz); glow = vec3(0.02, 0.55, 0.12) * exp(-pow(far_ / 0.42, 2.0)) + vTone * 0.05;`,
  })));
  const cells = new THREE.InstancedMesh(cellGeometry(20, 48), organic(look, { color: '#A80E16', deep: '#C2170F', rough: 0.14, gloss: 1.1, through: 0.9 }), 46);
  const rnd = stream(12);
  const [m, q, at] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3()];
  for (let i = 0; i < 46; i++) {
    const [a, d] = [rnd() * 6.28, 0.75 + rnd() ** 0.8 * 3.4];
    at.set(hit.x + Math.cos(a) * d * 1.15, 0, hit.z + Math.sin(a) * d * 0.8);
    at.y = poolHeight(at.x, at.z, hit) + 0.03 * rnd();
    q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.5, rnd() * 6, (rnd() - 0.5) * 1.5));
    cells.setMatrixAt(i, m.compose(at, q, new THREE.Vector3().setScalar(0.17 + 0.09 * rnd())));
  }
  scene.add(cells);

  const light = dots(look, 60);
  const put = (i: number, p: THREE.Vector3, k: number, size: number) => light.set(i, p.x, p.y, p.z + 0.1, 0.04 * k, 0.85 * k, 0.25 * k, size);
  put(0, fall, 0.3, 1.9);
  put(1, farTip, 0.22, 1.3);
  put(2, nearTip, 0.12, 0.8);
  put(3, hit, 0.25, 2.2);
  for (let i = 4; i < 60; i++) light.set(i, (rnd() - 0.5) * 5, (rnd() - 0.45) * 7, -7 + rnd() * 4.5, 0.1, 0.34 * rnd(), 0.24 * rnd(), 0.03 + 0.07 * rnd());
  light.flush();
  scene.add(light.points);
  look.uWave.value[0]!.set(fall.x, fall.y, fall.z, 0.75);
  look.uWavePower.value[0] = 0.22;

  camera.position.set(0, 1.3, view.away);
  camera.lookAt(0, -0.15, 0);
  look.uKey.value.set(-6, 7, 10);
  look.uFill.value.set(7, 0, 6);
  look.uBack.value.set(5, 6, -7);
  const lens = Object.assign(makeLens(), { focus: view.away - 0.8, blur: 0.16, bloom: 0.36, shafts: 0, exposure: 1.06 });
  return { scene, camera, lens, update: () => {} };
}

/** Where the venom lands the blood has set: a raised, quivering jelly in a bright liquid pool. */
function setBlood(x: number, z: number, hit: THREE.Vector3) {
  const [dx, dz] = [(x - hit.x) / 1.35, (z - hit.z) / 1.1];
  const d = Math.hypot(dx, dz) + 0.22 * noise3(x * 1.1, z * 1.1, 4) + 0.07 * noise3(x * 3, z * 3, 9);
  return { d, jelly: smooth(1.25, 1.0, d) };
}
function poolHeight(x: number, z: number, hit: THREE.Vector3) {
  const { d, jelly } = setBlood(x, z, hit);
  const r = Math.hypot(x - hit.x, z - hit.z);
  const lumps = 0.34 + 0.2 * fbm(x * 1.7, z * 1.7, 2, 2) + 0.04 * Math.cos(r * 13) * Math.exp(-r * 1.1) - 0.16 * Math.exp(-((r / 0.24) ** 2)) + 0.07 * Math.exp(-(((r - 0.36) / 0.11) ** 2));
  const liquid = 0.028 * Math.sin(d * 11) * Math.exp(-(d - 1) * 0.9) + 0.03 * fbm(x * 0.9, z * 0.9, 7, 2);
  return hit.y + (d < 1.25 ? lerp(liquid, lumps, jelly) : liquid);
}
function poolGeometry(hit: THREE.Vector3) {
  const [NX, NZ] = [420, 420];
  const [pos, tone, index]: [Float32Array, Float32Array, number[]] = [new Float32Array((NX + 1) * (NZ + 1) * 3), new Float32Array((NX + 1) * (NZ + 1) * 3), []];
  for (let j = 0, k = 0; j <= NZ; j++)
    for (let i = 0; i <= NX; i++, k++) {
      const [x, z] = [hit.x + lerp(-6.5, 6.5, i / NX), lerp(5, -9, (j / NZ) ** 1.25)];
      const { jelly } = setBlood(x, z, hit);
      pos.set([x, poolHeight(x, z, hit), z], k * 3);
      const lit = smooth(-6.5, 0.5, z) * smooth(6.4, 2.5, Math.abs(x - hit.x));
      tone.set([lerp(0.4, 0.15, jelly) * lit, lerp(0.006, 0.002, jelly) * lit, lerp(0.008, 0.007, jelly) * lit], k * 3);
      if (i < NX && j < NZ) index.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aTone', new THREE.BufferAttribute(tone, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
