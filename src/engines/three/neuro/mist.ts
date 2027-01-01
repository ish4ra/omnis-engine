// The midnight air: particles placed on the graphics processor, drifting fog, dark
// wisps, and the crimson tendrils of a half-finished dream.
import * as THREE from 'three';
import { stream } from '../blood/noise.ts';
import { COMMON, smoke, type Mood } from './glass.ts';
import { cable } from './tracts.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const quads = (count: number, seed: number) => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = new THREE.PlaneGeometry(1, 1).index;
  const plane = new THREE.PlaneGeometry(1, 1);
  g.setAttribute('position', plane.attributes.position!);
  g.setAttribute('uv', plane.attributes.uv!);
  const rnd = stream(seed);
  const fill = () => new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, rnd), 4);
  g.setAttribute('aA', fill());
  g.setAttribute('aB', fill());
  g.instanceCount = count;
  return g;
};
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

/** Thousands of drifting motes in a tall column around the subject. */
export function motes(mood: Mood, count: number, seed = 5) {
  const uniforms = { ...mood, uCentre: { value: new THREE.Vector3(0, -2, 0) }, uSize: { value: new THREE.Vector3(7, 13, 7) }, uLevel: { value: 1 }, uWarm: { value: 0 }, uCool: { value: 0.4 } };
  const mesh = new THREE.Mesh(
    quads(count, seed),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB; uniform vec3 uCentre, uSize; uniform float uLevel, uWarm, uCool;
        varying vec2 vU; varying vec3 vC;
        ${COMMON}
        void main() {
          vec3 s = fract(aA.xyz + vec3(0.006, 0.011, -0.007) * uTime * (0.4 + aB.x)) - 0.5;
          vec3 p = uCentre + s * uSize;
          p += 0.22 * vec3(wob(p * 0.7 + uTime * 0.16), wob(p.yzx * 0.6 - uTime * 0.13), wob(p.zxy * 0.7 + uTime * 0.11));
          vec4 e = viewMatrix * vec4(p, 1.0);
          float big = mix(0.012, 0.075, pow(aB.y, 9.0));
          float twinkle = 0.55 + 0.45 * sin(uTime * (0.5 + 1.6 * aB.z) + aB.w * 6.2832);
          // Each mote fades out before it wraps round to the other side.
          vec3 rim = smoothstep(vec3(0.5), vec3(0.40), abs(s));
          vC = mix(vec3(0.42, 0.24, 1.0), vec3(0.16, 0.62, 1.0), step(1.0 - uCool, aA.w));
          vC = mix(vC, vec3(1.0, 0.16, 0.28), step(1.0 - uWarm, fract(aA.w * 7.13)));
          vC *= uLevel * twinkle * rim.x * rim.y * rim.z * veil(-e.z) * smoothstep(0.5, 2.0, -e.z) * mix(1.9, 0.42, aB.y);
          e.xy += position.xy * big * 2.0;
          vU = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * e;
        }`,
      fragmentShader: 'varying vec2 vU; varying vec3 vC; void main() { float r = length(vU); gl_FragColor = vec4(vC * (pow(max(0.0, 1.0 - r), 2.4) * 1.3 + 0.7 * smoothstep(0.34, 0.1, r)), 1.0); }',
      ...additive,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 13;
  return { mesh, uniforms };
}

/** Broad sheets of smoke that always face the camera. Dark ones swallow light instead of adding it. */
export function fogBank(mood: Mood, count: number, seed: number, dark = false) {
  const uniforms = { ...mood, uCentre: { value: new THREE.Vector3(0, -2, 0) }, uSize: { value: new THREE.Vector3(8, 12, 6) }, uSmoke: { value: smoke() }, uLevel: { value: 1 }, uTone: { value: new THREE.Color(0.3, 0.16, 0.9) }, uTone2: { value: new THREE.Color(0.06, 0.3, 0.7) }, uWide: { value: 4.4 } };
  const mesh = new THREE.Mesh(
    quads(count, seed),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB; uniform vec3 uCentre, uSize; uniform float uWide;
        varying vec2 vU, vS; varying float vK, vMix;
        ${COMMON}
        void main() {
          vec3 s = aA.xyz - 0.5;
          vec3 p = uCentre + s * uSize + 0.6 * vec3(sin(uTime * 0.11 + aB.x * 6.0), sin(uTime * 0.08 + aB.y * 6.0), 0.0);
          vec4 e = viewMatrix * vec4(p, 1.0);
          float a = aB.z * 6.2832 + uTime * 0.03 * (aB.w - 0.5), w = uWide * (0.6 + 0.8 * aB.w);
          e.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * w * vec2(1.0, 0.75);
          vU = uv * 2.0 - 1.0;
          vS = uv * 0.62 + aB.xy + uTime * vec2(0.008, -0.005);
          vK = smoothstep(1.2, 4.0, -e.z); vMix = aA.w;
          gl_Position = projectionMatrix * e;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSmoke; uniform float uLevel; uniform vec3 uTone, uTone2; varying vec2 vU, vS; varying float vK, vMix;
        void main() {
          float r = length(vU);
          if (r > 1.0) discard;
          vec2 s = texture2D(uSmoke, vS).rg;
          float a = pow(1.0 - r, 1.3) * smoothstep(0.34, 0.85, s.x) * (0.45 + 0.9 * s.y) * vK * uLevel;
          gl_FragColor = ${dark ? 'vec4(uTone, clamp(a, 0.0, 0.92))' : 'vec4(mix(uTone, uTone2, vMix * vMix) * a, 1.0)'};
        }`,
      transparent: true,
      depthWrite: false,
      blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
    }),
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** The far background: near-black, with a slow indigo nebula behind the subject. */
export function backdrop(mood: Mood) {
  const uniforms = { ...mood, uSmoke: { value: smoke() }, uAt: { value: new THREE.Vector2(0.5, 0.6) }, uHalo: { value: new THREE.Color(0.1, 0.055, 0.34) }, uWide: { value: 0.42 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vU; uniform sampler2D uSmoke; uniform vec2 uAt; uniform vec3 uHalo; uniform float uTime, uWide;
        void main() {
          vec2 q = (vU - uAt) * vec2(0.62, 1.0);
          float n = texture2D(uSmoke, vU * vec2(0.5, 0.85) + uTime * 0.004).r, f = texture2D(uSmoke, vU * vec2(1.1, 1.9) - uTime * 0.006).g;
          float halo = exp(-dot(q, q) / (uWide * uWide));
          vec3 c = vec3(0.0010, 0.0016, 0.0050) + uHalo * halo * (0.10 + 0.75 * smoothstep(0.35, 0.85, n)) + vec3(0.02, 0.06, 0.15) * f * f * 0.10 * (0.15 + halo);
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthWrite: false,
      depthTest: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -20;
  return { mesh, uniforms };
}

/** Smoke ropes that curl out of a point and never form a figure. */
export function tendrils(mood: Mood, origins: THREE.Vector3[], count: number, seed: number) {
  const rnd = stream(seed);
  const ropes = Array.from({ length: count }, (_, i) => {
    const o = origins[i % origins.length]!;
    const side = Math.sign(o.z || 1);
    const out = new THREE.Vector3((rnd() - 0.35) * 1.7, (rnd() - 0.36) * 1.9, side * (0.25 + rnd() * 1.1)).normalize();
    const a = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(out).normalize();
    const b = new THREE.Vector3().crossVectors(out, a);
    const [reach, turns, wide, phase] = [1.7 + rnd() * 1.9, 0.8 + rnd() * 1.7, 0.16 + rnd() * 0.42, rnd() * 6.28];
    const points = Array.from({ length: 15 }, (_, k) => {
      const s = k / 14;
      const w = wide * s ** 0.8 * (1 + 0.7 * s);
      const t = phase + s * turns * 6.28;
      return o.clone().addScaledVector(out, reach * s).addScaledVector(a, Math.cos(t) * w).addScaledVector(b, Math.sin(t) * w).add(new THREE.Vector3(0, 0.55 * s * s, 0));
    });
    return cable({ points, radius: 0.055 + rnd() * 0.11, taper: 2.3, seed: rnd(), steps: 84, around: 9 }).geometry;
  });
  const uniforms = { ...mood, uSmoke: { value: smoke() }, uGrow: { value: 0 }, uLevel: { value: 1 } };
  const mesh = new THREE.Mesh(
    mergeGeometries(ropes)!,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aTrait; varying vec4 vT; varying vec3 vN, vP; varying float vAround;
        ${COMMON}
        void main() {
          vT = aTrait; vAround = uv.y;
          float s = aTrait.w;
          vec3 p = position + s * 0.2 * vec3(wob(position * 1.1 + uTime * 0.5), wob(position.yzx * 1.2 - uTime * 0.42), wob(position.zxy + uTime * 0.37));
          vP = p; vN = normal;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vT; varying vec3 vN, vP; varying float vAround; uniform sampler2D uSmoke; uniform float uGrow, uLevel;
        ${COMMON}
        void main() {
          float s = vT.w, grow = uGrow * (0.75 + 0.5 * vT.y);
          float nv = abs(dot(normalize(vN), normalize(cameraPosition - vP)));
          vec2 wisp = texture2D(uSmoke, vec2(vT.x * 0.5 - uTime * 0.22 + vT.y * 3.0, vAround + vT.y)).rg;
          float a = pow(nv, 1.7) * smoothstep(grow, grow - 0.22, s) * smoothstep(1.0, 0.45, s) * smoothstep(0.02, 0.34, s);
          a *= 0.18 + 1.25 * smoothstep(0.35, 0.95, wisp.y) * (0.5 + wisp.x);
          vec3 c = 0.36 * mix(vec3(1.9, 0.02, 0.07), vec3(0.42, 0.06, 1.0), smoothstep(0.12, 0.75, s + 0.25 * (wisp.x - 0.5)));
          c += vec3(2.2, 0.3, 0.2) * exp(-pow((s - grow + 0.13) / 0.05, 2.0)) * 0.16;
          gl_FragColor = vec4(c * a * uLevel * veil(distance(cameraPosition, vP)), 1.0);
        }`,
      ...additive,
      depthTest: false,
      side: THREE.FrontSide,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 11;
  return { mesh, uniforms };
}

/** Dream dust thrown out of a point in a slow spiral. uAge runs in seconds from the eruption. */
export function eruption(mood: Mood, origins: THREE.Vector3[], count: number, seed: number) {
  const g = quads(count, seed);
  g.setAttribute('aO', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => origins[Math.floor(i / 3) % origins.length]!.getComponent(i % 3)), 3));
  const uniforms = { ...mood, uAge: { value: -1 }, uLevel: { value: 1 } };
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB; attribute vec3 aO; uniform float uAge, uLevel; varying vec2 vU; varying vec3 vC;
        ${COMMON}
        void main() {
          // Each mote leaves in its own moment, lives about three seconds, and leaves again.
          float start = aB.x * 2.6, life = 2.2 + 1.8 * aB.y, run = uAge - start;
          float age = mod(max(run, 0.0), life), s = age / life;
          float a = aA.x * 6.2832, c = aA.y * 2.0 - 1.0, sn = sqrt(1.0 - c * c);
          vec3 d = vec3(cos(a) * sn, c, sin(a) * sn);
          d.z = mix(d.z, sign(aO.z) * abs(d.z), 0.7);
          float go = (1.0 - exp(-age * 1.25)) * (0.5 + 2.5 * aA.z * aA.z + 0.2);
          float t = (1.6 + aB.z) * s * 3.0 + aA.w * 6.2832;
          vec3 p = aO + d * go + (0.05 + 0.34 * s) * vec3(cos(t), 0.5 * sin(t * 1.3), sin(t)) + vec3(0.0, 0.4 * s * s, 0.0);
          p += 0.24 * s * vec3(wob(p * 1.6 + uTime * 0.4), wob(p.yzx * 1.6), wob(p.zxy * 1.5 - uTime * 0.3));
          float fade = 0.42 * step(0.0, run) * smoothstep(0.02, 0.2, s) * pow(1.0 - s, 1.4);
          vC = mix(vec3(2.4, 0.1, 0.14), vec3(0.6, 0.16, 1.6), smoothstep(0.1, 0.6, s + 0.3 * (aB.w - 0.5))) * fade * uLevel;
          vec4 e = viewMatrix * vec4(p, 1.0);
          vC *= veil(-e.z);
          e.xy += position.xy * mix(0.022, 0.085, pow(aB.w, 7.0)) * 2.0;
          vU = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * e;
        }`,
      fragmentShader: 'varying vec2 vU; varying vec3 vC; void main() { float r = length(vU); gl_FragColor = vec4(vC * (pow(max(0.0, 1.0 - r), 2.2) + 0.5 * smoothstep(0.35, 0.1, r)), 1.0); }',
      ...additive,
      depthTest: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  return { mesh, uniforms };
}
