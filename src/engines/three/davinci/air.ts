// What hangs in the air: thousands of dust motes, sunbeams, and the glowing
// streams of air a rotor pushes down.
import * as THREE from 'three';
import { stream } from '../blood/noise.ts';
import type { Phase } from './materials.ts';

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

export type DustOptions = { count?: number; centre: [number, number, number]; box: [number, number, number]; size?: number; bright?: number; drift?: [number, number, number]; seed?: number; colour?: THREE.ColorRepresentation };
/** One instanced card for each mote. They wander inside a box that repeats, so none ever pops in or out. */
export function dust(phase: Phase, { count = 2400, centre, box, size = 0.03, bright = 1, drift = [0.05, 0.09, 0.03], seed = 3, colour = '#FFC878' }: DustOptions) {
  const rnd = stream(seed);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => rnd()), 4));
  g.setAttribute('aKind', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 2 }, (_, i) => (i % 2 ? rnd() : 0.35 + rnd() ** 5 * 2.2)), 2));
  g.instanceCount = count;
  const uniforms = { uTime: phase.uTime, uCentre: { value: new THREE.Vector3(...centre) }, uBox: { value: new THREE.Vector3(...box) }, uDrift: { value: new THREE.Vector3(...drift) }, uSize: { value: size }, uBright: { value: bright }, uColour: { value: new THREE.Color(colour) } };
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      ...additive,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute vec2 aKind;
        uniform vec3 uCentre, uBox, uDrift; uniform float uTime, uSize; varying vec2 vC; varying float vK;
        void main() {
          vec3 u = fract(aAt.xyz + uDrift * uTime * (0.5 + aAt.w) / uBox * 4.0);
          vec3 edge = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
          vec3 p = uCentre + (u - 0.5) * uBox;
          p += 0.22 * vec3(sin(uTime * 0.7 + aAt.w * 40.0), sin(uTime * 0.55 + aAt.x * 40.0), cos(uTime * 0.6 + aAt.y * 40.0));
          vec4 e = viewMatrix * vec4(p, 1.0);
          float near = smoothstep(0.6, 3.0, -e.z);
          vK = edge.x * edge.y * edge.z * near * (0.45 + 0.55 * sin(uTime * (0.8 + aKind.y * 1.7) + aAt.z * 50.0));
          vC = position.xy;
          e.xy += position.xy * uSize * aKind.x;
          gl_Position = projectionMatrix * e;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColour; uniform float uBright; varying vec2 vC; varying float vK;
        void main() { float r = length(vC); gl_FragColor = vec4(uColour * uBright * max(0.0, vK) * pow(max(0.0, 1.0 - r), 2.0), 1.0); }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  return { mesh, uniforms };
}

/** Light standing in dusty air between two points: a soft card that always turns towards the camera. */
export function beam(phase: Phase, a: [number, number, number], b: [number, number, number], from: number, to: number, bright: number, colour: THREE.ColorRepresentation = '#FFB868') {
  const uniforms = { uTime: phase.uTime, uA: { value: new THREE.Vector3(...a) }, uB: { value: new THREE.Vector3(...b) }, uWide: { value: new THREE.Vector2(from, to) }, uBright: { value: bright }, uColour: { value: new THREE.Color(colour) } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 1, 1, 12).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      ...additive,
      side: THREE.DoubleSide,
      uniforms,
      vertexShader: /* glsl */ `
        uniform vec3 uA, uB; uniform vec2 uWide; varying vec2 vU;
        void main() {
          vec3 p = mix(uA, uB, position.y);
          vec3 s = normalize(cross(uB - uA, cameraPosition - p));
          vU = position.xy;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.x * mix(uWide.x, uWide.y, position.y), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uBright, uTime; uniform vec3 uColour; varying vec2 vU;
        float h(float x) { return fract(sin(x * 127.1) * 43758.5453); }
        float n(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
        void main() {
          float streak = 0.45 + 0.4 * n(vU.x * 5.0 + uTime * 0.09 + 20.0) + 0.3 * n(vU.x * 13.0 - uTime * 0.07 + 50.0);
          float k = pow(max(0.0, 1.0 - vU.x * vU.x), 1.6) * streak * smoothstep(0.0, 0.12, vU.y) * pow(1.0 - vU.y, 0.9);
          gl_FragColor = vec4(uColour * uBright * k, 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 11;
  return { mesh, uniforms };
}

/** Spiral streams of air: glowing tubes with light running along them. */
export function vortex(phase: Phase, count: number, shape: (strand: number, u: number) => THREE.Vector3) {
  const uniforms = { uTime: phase.uTime, uPower: { value: 0 }, uFlow: { value: 0 }, uWarm: { value: new THREE.Color('#FFB648') }, uCool: { value: new THREE.Color('#4FE0E8') } };
  const material = new THREE.ShaderMaterial({
    ...additive,
    uniforms,
    vertexShader: /* glsl */ `varying vec2 vU; varying vec3 vN, vV; void main() { vU = uv; vec4 e = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -e.xyz; gl_Position = projectionMatrix * e; }`,
    fragmentShader: /* glsl */ `
      uniform float uPower, uFlow; uniform vec3 uWarm, uCool; varying vec2 vU; varying vec3 vN, vV;
      void main() {
        float strand = floor(vU.y);
        float run = fract(vU.x * 2.2 - uFlow + strand * 0.37);
        float dash = smoothstep(0.0, 0.6, run) * smoothstep(1.0, 0.92, run);
        float ends = smoothstep(0.0, 0.1, vU.x) * smoothstep(1.0, 0.55, vU.x);
        float core = pow(abs(dot(normalize(vN), normalize(vV))), 1.5);
        vec3 c = mix(uWarm, uCool, smoothstep(0.05, 0.6, vU.x));
        gl_FragColor = vec4(c * uPower * ends * (0.16 + 1.7 * dash) * core, 1.0);
      }`,
  });
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, k) => shape(i, k / 59)));
    const g = new THREE.TubeGeometry(curve, 170, i % 3 ? 0.018 : 0.036, 6);
    // The strand's number rides in the whole part of v.
    const uv = g.attributes.uv!;
    for (let k = 0; k < uv.count; k++) uv.setY(k, i + Math.min(0.99, uv.getY(k)));
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 9;
    group.add(mesh);
  }
  return { group, uniforms };
}

/** Motes that leave a machine as it dissolves and rise away. */
export function ashes(points: THREE.Vector3[], seed: number, size = 0.035) {
  const rnd = stream(seed);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(points.flatMap((p) => p.toArray())), 3));
  g.setAttribute('aKind', new THREE.InstancedBufferAttribute(Float32Array.from({ length: points.length * 4 }, () => rnd()), 4));
  g.instanceCount = points.length;
  const uniforms = { uGone: { value: 0 }, uTime: { value: 0 }, uSize: { value: size } };
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      ...additive,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aAt; attribute vec4 aKind; uniform float uGone, uTime, uSize; varying vec2 vC; varying float vK;
        void main() {
          float t = clamp((uGone * 1.5 - aKind.x * 0.75) / 0.75, 0.0, 1.0);
          vec4 w = modelMatrix * vec4(aAt, 1.0);
          w.y += t * t * (2.2 + 3.4 * aKind.y);
          w.x += t * (0.9 * sin(t * 3.0 + aKind.z * 6.28) + 0.35 * sin(uTime * 1.1 + aKind.w * 30.0));
          w.z += t * 0.9 * cos(t * 2.6 + aKind.z * 6.28);
          vK = smoothstep(0.0, 0.06, t) * (1.0 - 0.8 * smoothstep(0.35, 1.0, t)) * (0.6 + 0.4 * sin(uTime * 3.0 + aKind.w * 50.0));
          vC = position.xy;
          vec4 e = viewMatrix * w;
          e.xy += position.xy * uSize * (0.5 + 1.6 * aKind.w * aKind.w);
          gl_Position = projectionMatrix * e;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vC; varying float vK; void main() { gl_FragColor = vec4(vec3(1.7, 0.95, 0.3) * vK * pow(max(0.0, 1.0 - length(vC)), 1.8), 1.0); }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 13;
  return { mesh, uniforms };
}
