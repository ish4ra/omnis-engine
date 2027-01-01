// Nerve fibres as thin tubes. Every point knows its distance from where the signal
// starts, so the shader can run pulses along it, stop them, or throw them back.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COMMON, type Mood } from './glass.ts';

export type Strand = { points: THREE.Vector3[]; radius: number; /** Radius at the far end, as a share. */ taper?: number; from?: number; seed: number; kind?: number; steps?: number; around?: number };

export function cable({ points, radius, taper = 1, from = 0, seed, kind = 0, steps = 60, around = 7 }: Strand) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const length = curve.getLength();
  const g = new THREE.TubeGeometry(curve, steps, radius, around);
  const [p, n] = [g.attributes.position!, g.attributes.normal!];
  const trait = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const u = Math.floor(i / (around + 1)) / steps;
    const shrink = radius * (1 - (1 + (taper - 1) * u));
    p.setXYZ(i, p.getX(i) - n.getX(i) * shrink, p.getY(i) - n.getY(i) * shrink, p.getZ(i) - n.getZ(i) * shrink);
    trait.set([from + u * length, seed, kind, u], i * 4);
  }
  g.setAttribute('aTrait', new THREE.BufferAttribute(trait, 4));
  return { geometry: g, length, curve };
}
export const bundle = (strands: Strand[]) => mergeGeometries(strands.map((s) => cable(s).geometry))!;

export type PulseOptions = { base: THREE.ColorRepresentation; pulse: THREE.ColorRepresentation; /** Pulses in one unit of length, and units travelled in a second. */ rate?: number; speed?: number; alpha?: number; additive?: boolean; depthTest?: boolean };

export function pulses(mood: Mood, o: PulseOptions) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...mood,
      uBase: { value: new THREE.Color(o.base) },
      uPulse: { value: new THREE.Color(o.pulse) },
      uRate: { value: o.rate ?? 0.8 },
      uSpeed: { value: o.speed ?? 2 },
      uAlpha: { value: o.alpha ?? 0.5 },
      uLevel: { value: 1 },
      /** Brightness of fibres of kind 1: those from the front of the brain. */
      uFront: { value: 0 },
      uFrontCol: { value: new THREE.Color('#38BDF8') },
      /** A barrier at this distance, shut since this second. */
      uStop: { value: 1e3 },
      uShutAt: { value: 1e6 },
      uBounce: { value: 0 },
      uJam: { value: 0 },
      /** One bright front running down, with the glow it leaves behind. */
      uHead: { value: -9 },
      uHeadCol: { value: new THREE.Color('#F59E0B') },
      uHeadLevel: { value: 0 },
      uWake: { value: 0 },
      uShow: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aTrait;
      varying vec4 vT; varying vec3 vP, vN;
      void main() { vT = aTrait; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec4 vT; varying vec3 vP, vN;
      uniform vec3 uBase, uPulse, uFrontCol, uHeadCol;
      uniform float uRate, uSpeed, uAlpha, uLevel, uFront, uStop, uShutAt, uBounce, uJam, uHead, uHeadLevel, uWake, uShow;
      ${COMMON}
      // Sharp at the front, with a tail that thins out behind it.
      float comet(float x) { float f = fract(x); return pow(f, 9.0) * smoothstep(1.0, 0.95, f) * 1.5 + 0.10 * pow(f, 2.0) * smoothstep(1.0, 0.95, f); }
      void main() {
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN);
        float nv = abs(dot(n, v)), fres = pow(1.0 - nv, 2.0);
        float d = vT.x, go = uTime * uSpeed;
        float front = vT.z, rate = uRate * mix(1.0, 1.5, front);
        float run = comet((d - go * mix(1.0, 1.9, front * step(0.01, uFront))) * rate + vT.y);
        // Past the barrier, only what had already gone through is still moving.
        float gone = smoothstep(0.02, -0.02, uTime - max(0.0, d - uStop) / uSpeed - uShutAt);
        float gate = d < uStop ? 1.0 : gone;
        vec3 pulse = mix(uPulse, uFrontCol, front);
        float behind = uHead - d;
        vec3 col = mix(uBase, uHeadCol * 0.35, 0.85 * uWake * step(0.0, behind)) * (0.22 + 0.9 * fres + 0.35 * nv);
        float level = uLevel * (1.0 - front) + front * max(uFront, uLevel);
        vec3 light = pulse * run * gate * level * 3.2;
        if (d < uStop) {
          float back = comet((2.0 * uStop - d - go) * rate + vT.y);
          light += mix(uPulse, vec3(1.0, 0.72, 0.4), 0.35) * back * uBounce * exp(-(uStop - d) * 1.3) * 2.6;
          float near = (uStop - d) / 0.12;
          light += uPulse * uJam * exp(-near * near) * (2.2 + 1.0 * sin(go * 6.2832 * rate + 1.0));
        }
        light += uHeadCol * uHeadLevel * (behind > 0.0 ? exp(-behind * 2.2) * 3.4 : exp(behind * 26.0) * 3.4);
        light += uHeadCol * uWake * step(0.0, behind) * (0.28 + 1.3 * comet((d - go * 0.8) * 0.9 + vT.y * 0.2));
        float keep = floorFade(vP.y) * uShow * smoothstep(0.0, 0.04, vT.w) ;
        float l = max(light.r, max(light.g, light.b));
        col += light * (0.55 + 0.6 * nv);
        float fog = veil(distance(cameraPosition, vP));
        gl_FragColor = ${o.additive ? 'vec4(col * uAlpha * keep * fog + light * 0.5 * keep * fog, 1.0)' : 'vec4(mix(uFog, col, fog), clamp(uAlpha + fres * 0.5 + l, 0.0, 1.0) * keep)'};
      }`,
    transparent: true,
    depthWrite: !o.additive,
    depthTest: o.depthTest ?? true,
    ...(o.additive && { blending: THREE.AdditiveBlending }),
  });
}
