// Bronze, brass, oak, iron, steel and linen: physically based materials whose
// grain, patina, hammer marks and weave are made in code.
import * as THREE from 'three';
import { hash } from '../blood/noise.ts';

export const INK = new THREE.Color('#F5C26B');
const SIZE = 512;

/** Value noise that repeats every (px, py) cells, 0 to 1. */
function tiled(x: number, y: number, px: number, py: number, seed: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - i, y - j];
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const at = (a: number, b: number) => hash((((i + a) % px) + px) % px, (((j + b) % py) + py) % py, seed);
  const [a, b] = [at(0, 0) + (at(1, 0) - at(0, 0)) * u, at(0, 1) + (at(1, 1) - at(0, 1)) * u];
  return a + (b - a) * v;
}
function clouds(u: number, v: number, px: number, py: number, seed: number, octaves: number) {
  let [sum, gain, all] = [0, 1, 0];
  for (let o = 0; o < octaves; o++, gain *= 0.5) {
    const k = 2 ** o;
    sum += gain * tiled(u * px * k, v * py * k, px * k, py * k, seed + o);
    all += gain;
  }
  return sum / all;
}
type Texel = { height: number; tone: number; rough: number };
/** One square of each surface. u and v run 0 to 1; the grain of oak runs along v. */
const SURFACES: Record<'oak' | 'cast' | 'forged' | 'polished' | 'linen', (u: number, v: number) => Texel> = {
  oak: (u, v) => {
    const bend = (clouds(u, v, 3, 1, 11, 3) - 0.5) * 0.26;
    const ring = clouds(u + bend, v, 14, 1, 21, 3);
    const fibre = clouds(u + bend * 0.5, v, 90, 4, 31, 2);
    const pore = Math.max(0, clouds(u + bend * 0.5, v, 120, 9, 41, 1) - 0.72) * 3.4;
    const stain = clouds(u, v, 4, 3, 51, 4);
    return { height: 0.5 * ring + 0.3 * fibre - 0.7 * pore, tone: 0.34 + 0.6 * ring + 0.32 * (fibre - 0.5) - 0.55 * pore + 0.5 * (stain - 0.5), rough: 0.62 + 0.3 * pore + 0.2 * (1 - ring) };
  },
  // Sand-cast bronze: soft swellings, small pits, dark patina lying in the hollows.
  cast: (u, v) => {
    const swell = clouds(u, v, 7, 7, 12, 3);
    const grit = clouds(u, v, 70, 70, 22, 2);
    const pit = Math.max(0, clouds(u, v, 38, 38, 32, 2) - 0.68) * 3;
    const age = clouds(u, v, 5, 5, 42, 5);
    const worn = THREE.MathUtils.smoothstep(age, 0.36, 0.64);
    return { height: 0.75 * swell + 0.12 * grit - 0.5 * pit, tone: 0.42 + 0.62 * worn - 0.4 * pit + 0.12 * (grit - 0.5), rough: 0.66 - 0.36 * worn + 0.3 * pit + 0.14 * (grit - 0.5) };
  },
  // Wrought iron: overlapping hammer marks.
  forged: (u, v) => {
    let near = 9;
    const N = 11;
    const [x, y] = [u * N, v * N];
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const [a, b] = [Math.floor(x) + i, Math.floor(y) + j];
        const [k, l] = [((a % N) + N) % N, ((b % N) + N) % N];
        near = Math.min(near, Math.hypot(a + 0.15 + 0.7 * hash(k, l, 5) - x, b + 0.15 + 0.7 * hash(k, l, 6) - y));
      }
    const rust = clouds(u, v, 6, 6, 52, 5);
    const grit = clouds(u, v, 80, 80, 62, 2);
    return { height: 0.9 * near * near + 0.1 * grit, tone: 0.55 + 0.5 * rust + 0.25 * (grit - 0.5), rough: 0.42 + 0.34 * rust };
  },
  // Plate armour: long polishing scratches and faint stains.
  polished: (u, v) => {
    const a = clouds(u, v, 3, 150, 13, 2);
    const b = clouds(u, v, 110, 4, 23, 2);
    const stain = clouds(u, v, 5, 5, 33, 5);
    return { height: 0.05 * a + 0.04 * b + 0.22 * clouds(u, v, 6, 6, 43, 2), tone: 0.72 + 0.35 * stain, rough: 0.42 - 0.26 * stain + 0.12 * (a - 0.5) + 0.2 * Math.max(0, stain - 0.62) };
  },
  linen: (u, v) => {
    const N = 64;
    const [x, y] = [u * N, v * N];
    const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
    const [fx, fy] = [Math.abs((x % 1) - 0.5) * 2, Math.abs((y % 1) - 0.5) * 2];
    const thread = over ? 1 - fx * fx : 1 - fy * fy;
    const slub = clouds(u, v, 64, 3, 14, 2) * 0.5 + clouds(u, v, 3, 64, 24, 2) * 0.5;
    const stain = clouds(u, v, 3, 3, 34, 5);
    return { height: 0.4 * thread * (0.7 + 0.6 * slub), tone: 0.52 + 0.2 * thread + 0.28 * slub + 1.1 * (stain - 0.5), rough: 0.9 };
  },
};
type Surface = keyof typeof SURFACES;

const cache = new Map<Surface, THREE.DataTexture>();
/** RG is the slope, B the tone, A the roughness. Repeats in both directions. */
function surfaceTexture(kind: Surface) {
  const old = cache.get(kind);
  if (old) return old;
  const all = Array.from({ length: SIZE * SIZE }, (_, i) => SURFACES[kind]((i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE));
  const h = (x: number, y: number) => all[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!.height;
  const data = new Uint8Array(SIZE * SIZE * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const t = all[y * SIZE + x]!;
      data.set([byte(0.5 + (h(x + 1, y) - h(x - 1, y)) * 1.6), byte(0.5 + (h(x, y + 1) - h(x, y - 1)) * 1.6), byte(t.tone * 0.7), byte(t.rough)], (y * SIZE + x) * 4);
    }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  cache.set(kind, t);
  return t;
}

/** How far one machine has turned from a drawing into the real thing, and back into dust. Shared by all its parts. */
export function makePhase() {
  return {
    uTime: { value: 0 },
    /** The machine is solid where dot(position, axis) is below the front. */
    uAxis: { value: new THREE.Vector3(0, 1, 0) },
    uFront: { value: 1e4 },
    /** 0 is whole, 1 is gone. */
    uGone: { value: 0 },
    /** Share of the drawing's lines already inked, and their brightness. */
    uDraw: { value: 0 },
    uInk: { value: 0 },
    /** Strain in the cables, 0 to 1. */
    uHot: { value: 0 },
  };
}
export type Phase = ReturnType<typeof makePhase>;

export type Finish = 'bronze' | 'brass' | 'gold' | 'oak' | 'oakDark' | 'oakPale' | 'iron' | 'ironDark' | 'steel' | 'linen' | 'rope' | 'leather' | 'glass' | 'stone' | 'cable';
type Recipe = { surface: Surface; color: string; metal: number; rough: number; scale: number; bump: number; tone?: [number, number]; env?: number; glow?: number; side?: THREE.Side };
const RECIPES: Record<Finish, Recipe> = {
  bronze: { surface: 'cast', color: '#B9772F', metal: 1, rough: 0.92, scale: 0.42, bump: 0.05 },
  brass: { surface: 'cast', color: '#E0A045', metal: 1, rough: 0.5, scale: 0.6, bump: 0.022, tone: [0.62, 0.55] },
  gold: { surface: 'polished', color: '#FFC765', metal: 1, rough: 0.5, scale: 0.6, bump: 0.02 },
  oak: { surface: 'oak', color: '#6B4327', metal: 0, rough: 0.8, scale: 0.4, bump: 0.05 },
  oakDark: { surface: 'oak', color: '#3E2716', metal: 0, rough: 0.85, scale: 0.4, bump: 0.055 },
  oakPale: { surface: 'oak', color: '#94683F', metal: 0, rough: 0.78, scale: 0.45, bump: 0.04 },
  iron: { surface: 'forged', color: '#6A6F78', metal: 1, rough: 0.95, scale: 0.7, bump: 0.035 },
  ironDark: { surface: 'forged', color: '#41454C', metal: 0.9, rough: 1, scale: 0.8, bump: 0.03 },
  steel: { surface: 'polished', color: '#7F868F', metal: 1, rough: 1, scale: 0.35, bump: 0.06, env: 0.72 },
  linen: { surface: 'linen', color: '#A98F66', metal: 0, rough: 1, scale: 0.55, bump: 0.03, glow: 0.04, side: THREE.DoubleSide },
  rope: { surface: 'linen', color: '#B8935C', metal: 0, rough: 1, scale: 3, bump: 0.01 },
  // Tensioned steel. Brightens with uHot, as the pull comes on.
  cable: { surface: 'polished', color: '#FFCB78', metal: 0.7, rough: 0.6, scale: 3, bump: 0.01, glow: 0.35 },
  leather: { surface: 'cast', color: '#4A2A18', metal: 0, rough: 0.9, scale: 0.9, bump: 0.03 },
  glass: { surface: 'polished', color: '#7C8896', metal: 1, rough: 0.6, scale: 0.35, bump: 0.02, env: 0.55, side: THREE.DoubleSide },
  stone: { surface: 'cast', color: '#241B14', metal: 0, rough: 0.9, scale: 0.16, bump: 0.1 },
};

const HEAD_V = /* glsl */ `attribute vec3 aT; attribute vec3 aTn; varying vec3 vT; varying vec3 vTn; varying vec3 vW;`;
const HEAD_F = /* glsl */ `
  varying vec3 vT, vTn, vW;
  uniform sampler2D uSurface; uniform float uScale, uBump, uFront, uGone, uTime, uGlass, uHot; uniform vec3 uAxis; uniform vec2 uTone;
  vec4 grain; vec3 slope; float burn;
  float cell(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float mottle(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(cell(i), cell(i + vec3(1, 0, 0)), f.x), mix(cell(i + vec3(0, 1, 0)), cell(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(cell(i + vec3(0, 0, 1)), cell(i + vec3(1, 0, 1)), f.x), mix(cell(i + vec3(0, 1, 1)), cell(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  void readSurface() {
    vec3 w = pow(abs(vTn), vec3(4.0)); w /= w.x + w.y + w.z + 1e-5;
    vec3 q = vT * uScale;
    vec4 a = texture2D(uSurface, q.zy), b = texture2D(uSurface, q.xz), c = texture2D(uSurface, q.xy);
    grain = a * w.x + b * w.y + c * w.z;
    vec2 ga = a.xy - 0.5, gb = b.xy - 0.5, gc = c.xy - 0.5;
    slope = w.x * vec3(0.0, ga.y, ga.x) + w.y * vec3(gb.x, 0.0, gb.y) + w.z * vec3(gc.x, gc.y, 0.0);
  }`;

/** One finish for one machine. */
export function finish(kind: Finish, phase: Phase, change: Partial<Recipe> = {}) {
  const r = { ...RECIPES[kind], ...change };
  const glass = kind === 'glass';
  const m = new THREE.MeshStandardMaterial({ color: r.color, metalness: r.metal, roughness: 1, envMapIntensity: r.env ?? 1, side: r.side ?? THREE.FrontSide, transparent: glass, depthWrite: !glass });
  m.polygonOffset = true;
  m.polygonOffsetFactor = m.polygonOffsetUnits = 1;
  const own = { uSurface: { value: surfaceTexture(r.surface) }, uScale: { value: r.scale }, uBump: { value: r.bump }, uTone: { value: new THREE.Vector2(...(r.tone ?? [0.35, 0.95])) }, uGlass: { value: glass ? 1 : 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own, phase);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${HEAD_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvT = aT; vTn = aTn; vW = (modelMatrix * vec4(position, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD_F}`)
      .replace(
        '#include <map_fragment>',
        `burn = 0.0;
        if (uFront < 9e3) {
          float ahead = uFront - dot(vW, uAxis) + (mottle(vW * 2.6) - 0.5) * 0.5;
          if (ahead < 0.0) discard;
          burn = exp(-ahead * 5.5);
        }
        if (uGone > 0.0) {
          float left = 0.65 * mottle(vW * 2.1 + 7.0) + 0.35 * mottle(vW * 7.0) - uGone * 1.08 + 0.02;
          if (left < 0.0) discard;
          burn += exp(-left * 26.0) * smoothstep(0.0, 0.08, uGone);
        }
        readSurface();
        diffuseColor.rgb *= uTone.x + uTone.y * grain.b / 0.7;
        ${r.metal ? 'diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.5, 0.42, 0.36), diffuseColor.rgb, smoothstep(0.15, 0.62, grain.b));' : ''}`,
      )
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(grain.a * ${r.rough.toFixed(3)}, 0.09, 1.0);`)
      .replace(
        '#include <normal_fragment_maps>',
        `{ // Tilts the surface by the slope of its texture, whichever way the part is turned.
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          float hx = dot(slope, dFdx(vT)) * uBump * uScale * 24.0, hy = dot(slope, dFdy(vT)) * uBump * uScale * 24.0;
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1) * faceDirection;
          vec3 g = sign(det) * (hx * r1 + hy * r2);
          normal = normalize(abs(det) * normal - g + 1e-9);
        }`,
      )
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(2.6, 1.3, 0.36) * burn + ${(r.glow ?? 0).toFixed(3)} * ${kind === 'cable' ? '(1.0 + 7.0 * uHot) * ' : ''}diffuseColor.rgb;`)
      .replace(
        '#include <opaque_fragment>',
        `// A mirror-bright edge one pixel wide would bloom into a smear, so highlights have a ceiling.
        float most = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), spare = ${kind === 'cable' ? '5.0' : '1.8'};
        if (most > 0.8) outgoingLight *= (0.8 + spare * (1.0 - exp((0.8 - most) / spare))) / most;
        ${glass ? '// Glass only catches the light; it never flares like bare steel.\noutgoingLight = min(outgoingLight, vec3(0.55)); float rimmed = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2); diffuseColor.a = clamp(0.05 + 0.7 * rimmed + 0.10 * dot(outgoingLight, vec3(0.3)), 0.0, 0.85);' : ''}
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `davinci-${kind === 'cable'}-${r.metal ? 1 : 0}-${glass}-${r.rough}-${r.glow ?? 0}`;
  return m;
}

/** A dark workshop with one warm window, a long lamp-lit strip and a faint cool rim, as reflected by metal. */
export function studio(warm = 1, cool = 1) {
  const [W, H] = [256, 128];
  const data = new Uint16Array(W * H * 4);
  const dir = new THREE.Vector3();
  const box = (d: THREE.Vector3, x: number, y: number, z: number, wide: number, soft: number) => THREE.MathUtils.smoothstep(d.dot(new THREE.Vector3(x, y, z).normalize()), wide - soft, wide);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const [theta, phi] = [((i + 0.5) / W - 0.5) * Math.PI * 2, ((j + 0.5) / H - 0.5) * Math.PI];
      dir.set(Math.cos(phi) * Math.cos(theta), Math.sin(phi), Math.cos(phi) * Math.sin(theta));
      const up = dir.y * 0.5 + 0.5;
      const c = [0.026 + 0.07 * up, 0.021 + 0.05 * up, 0.017 + 0.036 * up];
      const put = (k: number, r: number, g: number, b: number) => ((c[0]! += k * r), (c[1]! += k * g), (c[2]! += k * b));
      put(box(dir, -0.7, 0.62, 0.6, 0.93, 0.06) * warm, 9, 6.6, 4.1);
      put(box(dir, 0.95, 0.15, 0.35, 0.965, 0.03) * warm, 5, 3.1, 1.5);
      put(THREE.MathUtils.smoothstep(dir.y, 0.5, 0.58) * THREE.MathUtils.smoothstep(-dir.y, -0.74, -0.66) * THREE.MathUtils.smoothstep(dir.x, -0.2, 0.6) * warm, 1.5, 1.05, 0.65);
      put(box(dir, 0.35, 0.4, -0.9, 0.9, 0.08) * cool, 1.5, 2.1, 3.1);
      put(box(dir, -0.9, -0.05, -0.5, 0.95, 0.05) * cool, 1.1, 1.3, 1.6);
      put(THREE.MathUtils.smoothstep(-dir.y, 0.3, 1), 0.16, 0.085, 0.035);
      data.set([...c, 1].map((v) => THREE.DataUtils.toHalfFloat(v)), (j * W + i) * 4);
    }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
