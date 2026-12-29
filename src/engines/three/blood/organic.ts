// One wet, living material for everything in the bloodstream: soft light that
// bleeds through, a glossy film on top, a bright rim, warm fog and shockwave light.
import * as THREE from 'three';
import { noise3, stream } from './noise.ts';

export const WAVES = 6;

/** Light, fog and shockwaves, shared by every material in one scene. */
export function makeLook() {
  return {
    uTime: { value: 0 },
    uKey: { value: new THREE.Vector3(0, 2, 4) },
    uKeyCol: { value: new THREE.Color(1, 0.86, 0.76).multiplyScalar(1.5) },
    uKeyFall: { value: 0.03 },
    uFill: { value: new THREE.Vector3(-4, -2, 0) },
    uFillCol: { value: new THREE.Color(0.32, 0.07, 0.09) },
    uBack: { value: new THREE.Vector3(0, 0, -40) },
    uBackCol: { value: new THREE.Color(1, 0.3, 0.16).multiplyScalar(1.1) },
    uFog: { value: new THREE.Color(0.4, 0.05, 0.03) },
    uFogD: { value: 0.042 },
    uEnvLow: { value: new THREE.Color(0.1, 0.008, 0.012) },
    uEnvHigh: { value: new THREE.Color(0.3, 0.06, 0.05) },
    /** xyz is the centre, w the radius reached. */
    uWave: { value: Array.from({ length: WAVES }, () => new THREE.Vector4(0, 0, 0, -1)) },
    uWavePower: { value: new Array<number>(WAVES).fill(0) },
    uWaveCol: { value: new THREE.Color(0.75, 1, 0.25) },
  };
}
export type Look = ReturnType<typeof makeLook>;

const LIGHT = /* glsl */ `
  uniform vec3 uKey, uKeyCol, uFill, uFillCol, uBack, uBackCol, uFog, uEnvLow, uEnvHigh, uWaveCol;
  uniform float uKeyFall, uFogD, uTime;
  uniform vec4 uWave[${WAVES}];
  uniform float uWavePower[${WAVES}];

  // A studio around the scene: dark below, warm above, with two long softboxes.
  vec3 studio(vec3 r, float rough) {
    vec3 c = mix(uEnvLow, uEnvHigh, smoothstep(-0.7, 0.9, r.y));
    float e = mix(0.05, 0.5, rough);
    float box1 = smoothstep(0.80 - e, 0.86 + e * 0.6, dot(r, normalize(vec3(-0.45, 0.72, 0.52))));
    float strip = 0.6 * smoothstep(0.22 + e, 0.10, abs(r.x - 0.55)) * smoothstep(-0.2 - e, 0.35 + e, r.y) * step(0.0, r.z + 0.4);
    return c + uKeyCol * (box1 * 1.1 + strip * 0.55) * (1.0 - rough * 0.75);
  }
  vec3 waves(vec3 p) {
    float w = 0.0;
    for (int i = 0; i < ${WAVES}; i++) {
      if (uWavePower[i] <= 0.0) continue;
      float d = distance(p, uWave[i].xyz) - uWave[i].w;
      w += uWavePower[i] * (exp(-d * d * 5.0) + 0.1 * exp(-max(0.0, -d) * 0.9) * step(d, 0.0));
    }
    return uWaveCol * w;
  }
  vec3 fogged(vec3 c, float d) { return mix(uFog, c, exp(-pow(d * uFogD, 1.35))); }

  vec3 wet(vec3 albedo, vec3 deep, float rough, float gloss, float through, vec3 n, vec3 v, vec3 p) {
    float nv = clamp(dot(n, v), 0.0, 1.0);
    vec3 toKey = uKey - p;
    float kd = dot(toKey, toKey);
    vec3 l = toKey / sqrt(kd);
    vec3 key = uKeyCol / (1.0 + kd * uKeyFall);
    float nl = dot(n, l);
    // Light wraps past the terminator and comes back redder.
    vec3 col = albedo * key * max(0.0, nl) + deep * key * 0.4 * smoothstep(-0.65, 0.5, nl) * (1.0 - 0.6 * max(0.0, nl));
    vec3 lf = normalize(uFill - p);
    col += mix(deep, albedo, 0.5) * uFillCol * (0.5 + 0.5 * dot(n, lf)) * 0.8;
    // Folds and undersides hold shadow.
    col *= 0.3 + 0.7 * smoothstep(-0.9, 0.7, nl);
    // Back light shining through thin parts.
    vec3 lb = normalize(uBack - p);
    float t = pow(clamp(dot(v, -normalize(lb + n * 0.35)), 0.0, 1.0), 2.5);
    col += deep * uBackCol * through * (t * 1.6 + 0.35 * pow(1.0 - nv, 2.0));
    // Glossy film: sharp highlight, reflected studio, bright rim.
    float e = mix(900.0, 18.0, sqrt(rough));
    vec3 h = normalize(l + v);
    float f = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
    col += key * gloss * pow(max(0.0, dot(n, h)), e) * (e + 8.0) * 0.006;
    vec3 hb = normalize(lb + v);
    col += uBackCol * gloss * pow(max(0.0, dot(n, hb)), e * 0.35) * (e * 0.35 + 8.0) * 0.004;
    col += studio(reflect(-v, n), rough) * gloss * (f + 0.045);
    return col + waves(p) * (0.2 + 0.8 * pow(1.0 - nv, 1.5)) ;
  }`;

const VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vP;
  varying vec3 vN;
  varying vec2 vUv;
  varying vec3 vLocal;
  #ifdef CELLS
    attribute vec4 aTraits; // darkness, bend, glow, seed
    varying vec4 vTraits;
  #endif
  #ifdef WALL
    attribute vec3 aTangent;
    varying vec3 vT;
  #endif
  #ifdef TONED
    attribute vec3 aTone;
    varying vec3 vTone;
  #endif
  VERT_HEAD
  void main() {
    vUv = uv;
    vec3 p = position;
    vec3 n = normal;
    vLocal = position;
    #ifdef TONED
      vTone = aTone;
    #endif
    #ifdef CELLS
      vTraits = aTraits;
      // Real cells flex: each one is slightly cupped or folded.
      float bend = aTraits.y;
      p.y += bend * (p.x * p.x + 0.35 * p.z * p.z);
      n = normalize(n - vec3(2.0 * bend * p.x, 0.0, 0.7 * bend * p.z) * n.y);
    #endif
    VERT_BODY
    #ifdef USE_INSTANCING
      p = (instanceMatrix * vec4(p, 1.0)).xyz;
      // Correct for stretched instances.
      mat3 im = mat3(instanceMatrix);
      n = im * (n / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
    #endif
    vec4 w = modelMatrix * vec4(p, 1.0);
    vP = w.xyz;
    vN = normalize(mat3(modelMatrix) * n);
    #ifdef WALL
      vT = normalize(mat3(modelMatrix) * aTangent);
    #endif
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FRAG = /* glsl */ `
  varying vec3 vP;
  varying vec3 vN;
  varying vec2 vUv;
  varying vec3 vLocal;
  uniform vec3 uColor, uDeep, uGlow;
  uniform float uRough, uGloss, uThrough, uOpacity;
  #ifdef CELLS
    varying vec4 vTraits;
  #endif
  #ifdef WALL
    varying vec3 vT;
    uniform sampler2D uSkin;
    uniform vec2 uRepeat;
    uniform float uBump;
  #endif
  #ifdef TONED
    varying vec3 vTone;
  #endif
  ${LIGHT}
  FRAG_HEAD
  void main() {
    vec3 v = normalize(cameraPosition - vP);
    vec3 n = normalize(vN);
    if (dot(n, v) < 0.0) n = -n;
    vec3 albedo = uColor;
    vec3 deep = uDeep;
    vec3 glow = uGlow;
    float rough = uRough, gloss = uGloss, alpha = uOpacity;
    #ifdef WALL
      vec4 skin = texture2D(uSkin, vUv * uRepeat);
      vec4 fine = texture2D(uSkin, vUv * uRepeat * 3.7 + 0.31);
      vec3 b = cross(n, vT);
      vec2 g = (skin.xy - 0.5) * uBump + (fine.xy - 0.5) * uBump * 0.45;
      n = normalize(n + b * g.x + vT * g.y);
      albedo *= 0.62 + 0.62 * skin.z;
      deep *= 0.7 + 0.6 * skin.w;
      rough = clamp(rough + (1.0 - skin.z) * 0.18, 0.02, 1.0);
    #endif
    #ifdef CELLS
      // Thin in the dimple, thick at the rim.
      float r = length(vLocal.xz);
      float dimple = 1.0 - smoothstep(0.1, 0.62, r);
      albedo = mix(albedo, albedo * vec3(0.5, 0.3, 0.32), dimple * 0.85) * (1.0 - 0.72 * vTraits.x);
      deep = mix(deep, deep * vec3(1.25, 0.9, 0.8), dimple) * (1.0 - 0.8 * vTraits.x);
      glow += uGlow * vTraits.z;
    #endif
    #ifdef TONED
      albedo *= vTone;
      deep *= vTone;
      glow *= vTone;
    #endif
    FRAG_BODY
    vec3 col = wet(albedo, deep, rough, gloss, uThrough, n, v, vP) + glow;
    float d = distance(cameraPosition, vP);
    gl_FragColor = vec4(fogged(col, d), alpha);
  }`;

export type OrganicOptions = {
  color: THREE.ColorRepresentation;
  deep: THREE.ColorRepresentation;
  glow?: THREE.ColorRepresentation;
  rough?: number;
  gloss?: number;
  through?: number;
  opacity?: number;
  cells?: boolean;
  /** A colour for each point or instance, in the attribute aTone. */
  toned?: boolean;
  skin?: { map: THREE.Texture; repeat: [number, number]; bump: number };
  side?: THREE.Side;
  transparent?: boolean;
  /** Extra GLSL. Bodies may change p and n, or albedo, deep, glow, rough, gloss, alpha and n. */
  vertHead?: string;
  vertBody?: string;
  fragHead?: string;
  fragBody?: string;
  uniforms?: Record<string, THREE.IUniform>;
  params?: THREE.ShaderMaterialParameters;
};

export function organic(look: Look, o: OrganicOptions) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT.replace('VERT_HEAD', o.vertHead ?? '').replace('VERT_BODY', o.vertBody ?? ''),
    fragmentShader: FRAG.replace('FRAG_HEAD', o.fragHead ?? '').replace('FRAG_BODY', o.fragBody ?? ''),
    defines: { ...(o.cells && { CELLS: '' }), ...(o.skin && { WALL: '' }), ...(o.toned && { TONED: '' }) },
    uniforms: {
      ...look,
      uColor: { value: new THREE.Color(o.color) },
      uDeep: { value: new THREE.Color(o.deep) },
      uGlow: { value: new THREE.Color(o.glow ?? '#000') },
      uRough: { value: o.rough ?? 0.25 },
      uGloss: { value: o.gloss ?? 1 },
      uThrough: { value: o.through ?? 1 },
      uOpacity: { value: o.opacity ?? 1 },
      ...(o.skin && { uSkin: { value: o.skin.map }, uRepeat: { value: new THREE.Vector2(...o.skin.repeat) }, uBump: { value: o.skin.bump } }),
      ...o.uniforms,
    },
    side: o.side ?? THREE.FrontSide,
    transparent: o.transparent ?? false,
    depthWrite: !o.transparent,
    ...o.params,
  });
}

/** Light only: droplets, sparks and glows that add to what is behind them. */
export function dots(look: Look, count: number) {
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const col = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  g.setAttribute('position', pos);
  g.setAttribute('aCol', col);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...look, uScale: { value: 1920 } },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; // colour and size
      uniform float uScale;
      varying vec3 vC;
      varying float vD;
      void main() {
        vec4 e = modelViewMatrix * vec4(position, 1.0);
        vD = -e.z;
        vC = aCol.rgb;
        gl_PointSize = clamp(aCol.a * uScale * projectionMatrix[1][1] * 0.5 / max(0.2, -e.z), 0.0, 420.0);
        gl_Position = projectionMatrix * e;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFogD;
      varying vec3 vC;
      varying float vD;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = pow(max(0.0, 1.0 - r), 2.2);
        gl_FragColor = vec4(vC * a * exp(-pow(vD * uFogD, 1.35)) * smoothstep(0.2, 1.4, vD), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = 10;
  return {
    points,
    set(i: number, x: number, y: number, z: number, r: number, gr: number, b: number, size: number) {
      pos.setXYZ(i, x, y, z);
      col.setXYZW(i, r, gr, b, size);
    },
    flush: () => void (pos.needsUpdate = col.needsUpdate = true),
  };
}

let skinCache: THREE.DataTexture | null = null;
/** The lining of a vessel: long flat cells packed edge to edge. xy is the slope, z the height, w slow blotches. Tiles in both directions. */
export function vesselSkin() {
  if (skinCache) return skinCache;
  const S = 512;
  const [NX, NY] = [14, 7];
  const rnd = stream(77);
  const seeds = Array.from({ length: NX * NY }, () => [rnd(), rnd()] as const);
  const height = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const [u, v] = [(x / S) * NX, (y / S) * NY];
      const [cu, cv] = [Math.floor(u), Math.floor(v)];
      let [d1, d2] = [9, 9];
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const [a, b] = seeds[((cv + j + NY) % NY) * NX + ((cu + i + NX) % NX)]!;
          const d = Math.hypot(u - cu - i - a, v - cv - j - b);
          if (d < d1) [d1, d2] = [d, d1];
          else if (d < d2) d2 = d;
        }
      const edge = Math.min(1, (d2 - d1) * 2.6);
      height[y * S + x] = edge ** 0.55 * 0.75 + 0.25 * (1 - d1);
    }
  const at = (x: number, y: number) => height[((y + S) % S) * S + ((x + S) % S)]!;
  const data = new Uint8Array(S * S * 4);
  const loop = (x: number, y: number, k: number) => {
    // Noise on a torus, so it tiles.
    const [a, b] = [(x / S) * Math.PI * 2, (y / S) * Math.PI * 2];
    return noise3(Math.cos(a) * k + 5, Math.sin(a) * k + Math.cos(b) * k, Math.sin(b) * k + 9);
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      data[i] = 128 + Math.max(-127, Math.min(127, (at(x - 1, y) - at(x + 1, y)) * 520));
      data[i + 1] = 128 + Math.max(-127, Math.min(127, (at(x, y - 1) - at(x, y + 1)) * 520));
      data[i + 2] = at(x, y) * 255;
      data[i + 3] = 128 + 127 * Math.max(-1, Math.min(1, 0.6 * loop(x, y, 1.4) + 0.4 * loop(x, y, 3.3)));
    }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return (skinCache = t);
}
