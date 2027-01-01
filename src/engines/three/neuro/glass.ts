// Dark holographic glass for the brain and the spine: almost black where it faces
// the camera, bright where it turns away, with light that moves inside it.
import * as THREE from 'three';
import { fbm, noise3 } from '../blood/noise.ts';

/** The midnight palette. Indigo is sleep, ice is the waking mind, amber is the lock, crimson is fear. */
export const VOID = '#040610';
export const VIOLET = '#8B5CF6';
export const ICE = '#38BDF8';
export const AMBER = '#F59E0B';
export const CRIMSON = '#F43F5E';

export const SPOTS = 5;

/** Light, fog and glowing regions, shared by every material in one scene. */
export function makeMood() {
  return {
    uTime: { value: 0 },
    uKey: { value: new THREE.Vector3(3, 6, 6) },
    uKeyCol: { value: new THREE.Color(0.75, 0.82, 1) },
    uFog: { value: new THREE.Color('#0B0A24') },
    uFogD: { value: 0.034 },
    /** Strength of the dream waves that cross the cortex. */
    uRem: { value: 1 },
    /** Everything fades away below this height. */
    uFloor: { value: -40 },
    /** xyz is the centre, w the reach. */
    uSpot: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4(0, 0, 0, 1)) },
    uSpotCol: { value: Array.from({ length: SPOTS }, () => new THREE.Color(0, 0, 0)) },
  };
}
export type Mood = ReturnType<typeof makeMood>;

export const COMMON = /* glsl */ `
  uniform float uTime, uFogD, uFloor, uRem;
  uniform vec3 uKey, uKeyCol, uFog;
  // Cheap smooth wandering, -1 to 1.
  float wob(vec3 p) { return (sin(p.x * 2.1 + 1.7 * sin(p.y * 1.3 + p.z)) + sin(p.y * 2.7 + 1.3 * sin(p.z * 1.9 - p.x)) + sin(p.z * 2.3 + 1.5 * sin(p.x * 1.1 + p.y * 0.7))) / 3.0; }
  float veil(float d) { return exp(-pow(d * uFogD, 1.4)); }
  float floorFade(float y) { return smoothstep(uFloor - 1.6, uFloor + 0.4, y); }`;

const VERT = /* glsl */ `
  varying vec3 vP, vN, vL;
  #ifdef FOLDED
    attribute float aFold;
    varying float vFold;
  #endif
  #ifdef LIT
    attribute vec3 aLit;
    varying vec3 vLit;
  #endif
  void main() {
    vL = position;
    vec3 p = position, n = normal;
    #ifdef FOLDED
      vFold = aFold;
    #endif
    #ifdef LIT
      vLit = aLit;
    #endif
    #ifdef USE_INSTANCING
      p = (instanceMatrix * vec4(p, 1.0)).xyz;
      mat3 im = mat3(instanceMatrix);
      n = im * (n / max(vec3(1e-6), vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]))));
    #endif
    vec4 w = modelMatrix * vec4(p, 1.0);
    vP = w.xyz;
    vN = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/** Dissolves everything nearer than a wandering plane, for the cutaway. */
const CUT = /* glsl */ `
  #ifdef CUTAWAY
    uniform float uCut;
    float cutEdge(vec3 p) { return uCut - (p.z + 0.045 * wob(p * 2.2) + 0.008 * wob(p * 9.0)); }
  #endif`;

const FRAG = /* glsl */ `
  varying vec3 vP, vN, vL;
  uniform vec3 uBody, uRim, uCrease, uGlow;
  uniform float uAlpha, uRimK, uSharp, uShow, uPolish, uLitK;
  uniform vec4 uSpot[${SPOTS}];
  uniform vec3 uSpotCol[${SPOTS}];
  #ifdef FOLDED
    varying float vFold;
  #endif
  #ifdef LIT
    varying vec3 vLit;
  #endif
  ${COMMON}
  ${CUT}
  FRAG_HEAD
  void main() {
    float cutGlow = 0.0;
    #ifdef CUTAWAY
      float edge = cutEdge(vP);
      if (edge < 0.0) discard;
      cutGlow = exp(-edge * 26.0);
    #endif
    vec3 v = normalize(cameraPosition - vP), n = normalize(vN);
    if (dot(n, v) < 0.0) n = -n;
    float fold = 1.0;
    #ifdef FOLDED
      fold = vFold;
    #endif
    vec3 body = uBody, rim = uRim, glow = uGlow;
    float alpha = uAlpha;
    FRAG_BODY
    float nv = clamp(dot(n, v), 0.0, 1.0);
    float fres = pow(1.0 - nv, uSharp);
    vec3 l = normalize(uKey - vP), h = normalize(l + v), r = reflect(-v, n);
    float wrap = smoothstep(-0.7, 1.0, dot(n, l));
    vec3 col = body * (0.16 + 1.0 * wrap * wrap) * (0.3 + 0.7 * fold);
    col += rim * fres * uRimK * (0.45 + 0.55 * fold);
    // Two soft windows and a hard glint, as on polished glass.
    float win = smoothstep(0.80, 0.93, dot(r, normalize(vec3(0.5, 0.75, 0.42)))) * 0.5 + smoothstep(0.86, 0.97, dot(r, normalize(vec3(-0.55, 0.2, 0.8)))) * 0.28;
    col += uKeyCol * uPolish * (win * 0.42 + pow(max(0.0, dot(n, h)), 120.0) * 1.9) * (0.35 + 0.65 * fold);
    // A cold edge of light from behind.
    col += vec3(0.16, 0.42, 0.75) * pow(1.0 - nv, 3.0) * smoothstep(0.0, 0.9, dot(n, normalize(vec3(-0.5, 0.35, -0.8)))) * 1.4;
    float lit = 0.0;
    #ifdef FOLDED
      // Sleep: slow violet waves, brightest along the crowns of the folds.
      vec3 q = vP + 0.28 * vec3(wob(vP * 1.1 + 4.0), wob(vP * 1.2), wob(vP * 1.3 - 3.0));
      float w1 = pow(0.5 + 0.5 * sin(dot(q, vec3(2.5, 1.5, 0.9)) - uTime * 1.55), 5.0);
      float w2 = pow(0.5 + 0.5 * sin(dot(q, vec3(-1.6, 2.6, -1.3)) - uTime * 1.05 + 2.0), 7.0);
      float dream = (w1 + 0.75 * w2) * uRem;
      vec3 violet = mix(vec3(0.20, 0.07, 0.92), vec3(0.42, 0.13, 0.98), w2);
      col += violet * dream * (0.06 + 0.42 * fold * fold + 0.45 * fres);
      lit += dream * 0.22;
      col += uCrease * pow(1.0 - fold, 1.6) * (0.55 + 0.9 * dream);
    #endif
    for (int i = 0; i < ${SPOTS}; i++) {
      float d = distance(vP, uSpot[i].xyz) / uSpot[i].w;
      vec3 s = uSpotCol[i] * exp(-d * d * 1.6) * (0.28 + 0.72 * fold * fold + 0.5 * fres);
      col += s;
      lit += max(s.r, max(s.g, s.b)) * 0.45;
    }
    col += glow * (0.35 + 0.65 * fres);
    #ifdef LIT
      col += vLit * (0.25 + 1.1 * fres) * uLitK;
      lit += max(vLit.r, max(vLit.g, vLit.b)) * 0.3 * uLitK;
    #endif
    col += vec3(0.62, 0.5, 1.6) * cutGlow;
    alpha = clamp(alpha + (1.0 - alpha) * fres * 0.9 + lit + cutGlow, 0.0, 1.0);
    float keep = floorFade(vP.y);
    gl_FragColor = vec4(mix(uFog, col, veil(distance(cameraPosition, vP))), alpha * uShow * keep);
  }`;

export type GlassOptions = {
  body: THREE.ColorRepresentation;
  rim: THREE.ColorRepresentation;
  crease?: THREE.ColorRepresentation;
  /** How solid it is where it faces the camera. */
  alpha?: number;
  rimK?: number;
  /** Strength of reflections. */
  polish?: number;
  /** Instanced parts only: how strongly each one's own light fills it. */
  litK?: number;
  /** Higher is a thinner bright edge. */
  sharp?: number;
  folded?: boolean;
  cutaway?: boolean;
  /** Every instance has a light of its own, in the attribute aLit. */
  instanced?: boolean;
  head?: string;
  /** Extra GLSL that may change n, fold, body, rim, glow and alpha. */
  tune?: string;
  uniforms?: Record<string, THREE.IUniform>;
  params?: THREE.ShaderMaterialParameters;
};

export function glass(mood: Mood, o: GlassOptions) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG.replace('FRAG_HEAD', o.head ?? '').replace('FRAG_BODY', o.tune ?? ''),
    defines: { ...(o.folded && { FOLDED: '' }), ...(o.cutaway && { CUTAWAY: '' }), ...(o.instanced && { LIT: '' }) },
    uniforms: {
      ...mood,
      uBody: { value: new THREE.Color(o.body) },
      uRim: { value: new THREE.Color(o.rim) },
      uCrease: { value: new THREE.Color(o.crease ?? '#000') },
      uGlow: { value: new THREE.Color(0, 0, 0) },
      uAlpha: { value: o.alpha ?? 0.5 },
      uRimK: { value: o.rimK ?? 1 },
      uSharp: { value: o.sharp ?? 2.4 },
      uShow: { value: 1 },
      uPolish: { value: o.polish ?? 1 },
      uLitK: { value: o.litK ?? 1 },
      ...(o.cutaway && { uCut: { value: 99 } }),
      ...o.uniforms,
    },
    transparent: true,
    ...o.params,
  });
}

/** Writes only depth, so a glass shell shows its nearest surface instead of every layer at once. */
export function depthOnly(mood: Mood, uCut: THREE.IUniform) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: `varying vec3 vP; ${COMMON} ${CUT}\nvoid main() { if (cutEdge(vP) < 0.0) discard; gl_FragColor = vec4(0.0); }`,
    defines: { CUTAWAY: '' },
    uniforms: { ...mood, uCut },
    colorWrite: false,
    transparent: true,
  });
}

let smokeCache: THREE.DataTexture | null = null;
/** Soft tileable smoke. r is broad cloud, g is fine wisps. */
export function smoke() {
  if (smokeCache) return smokeCache;
  const S = 192;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const [a, b] = [(x / S) * Math.PI * 2, (y / S) * Math.PI * 2];
      const [u, v, w, z] = [Math.cos(a) * 0.9, Math.sin(a) * 0.9, Math.cos(b) * 0.9, Math.sin(b) * 0.9];
      const broad = fbm(u + w * 1.3 + 7, v + z * 1.3, w - u * 0.6 + 3, 4);
      const fine = 1 - Math.abs(fbm(u * 2.3 + w * 2 + 3, v * 2.3 + z * 2, z * 1.7 - v + 11, 4)) * 2.6 + 0.2 * noise3(u * 3, v * 3, w * 3);
      const i = (y * S + x) * 4;
      data[i] = Math.min(255, Math.max(0, 128 + broad * 210));
      data[i + 1] = Math.min(255, Math.max(0, fine * 255));
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return (smokeCache = t);
}
