// A block of layered ground: amber vibration races through it, then climbs from
// four contact points into bundles of nerve-like fibres. No animal is modelled. An illustration, not to scale.
import { ThreeCanvas } from '@remotion/three';
import { useMemo } from 'react';
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from 'remotion';
import * as THREE from 'three';
import { additive, AMBER, CYAN, dotTexture, during, Label } from './glow.tsx';

const HALF = 9;
const DEPTH = 5;
/** Top of each layer, from the surface down, and its colour. */
const LAYERS = [
  { top: 0, colour: '#9A7650' },
  { top: -0.8, colour: '#6E5A4C' },
  { top: -2.0, colour: '#4B5563' },
  { top: -3.3, colour: '#35506A' },
  { top: -4.8, colour: '#2A4560' },
  { top: -6.6, colour: '#1E3850' },
];
const FLOOR = -9;
const relief = (layer: number, x: number) => (layer ? 0.26 * Math.sin(x * 0.55 + layer * 1.9) + 0.12 * Math.sin(x * 1.3 + layer * 4) : 0.05 * Math.sin(x * 1.1));

const VERT = /* glsl */ `
  varying vec3 vP;
  varying vec3 vN;
  varying float vTopRelief;
  uniform float uLayer;
  void main() {
    vTopRelief = uLayer > 0.5 ? 0.26 * sin(position.x * 0.55 + uLayer * 1.9) + 0.12 * sin(position.x * 1.3 + uLayer * 4.0) : 0.05 * sin(position.x * 1.1);
    vP = position;
    vN = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColour;
  uniform vec3 uAmber;
  uniform float uTop;
  varying vec3 vP;
  varying vec3 vN;
  varying float vTopRelief;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float grain(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float face = abs(vN.z);
    vec2 q = vec2(vP.x + vP.z * 0.6, vP.y);
    float g = grain(q * vec2(1.6, 7.0)) * 0.5 + grain(q * vec2(5.0, 17.0)) * 0.3 + grain(q * 38.0) * 0.2;
    vec3 col = uColour * (0.42 + g * 0.75) * (0.55 + 0.45 * face);
    // Wave fronts spread from a deep source at the lower left.
    float r = length(vec2(vP.x + 9.5, (vP.y + 8.5) * 1.05));
    float phase = r * 1.5 - uTime * 4.2 + (g - 0.5) * 0.16;
    // Ripples travel in bursts: a sharp front with finer ones trailing it.
    float burst = pow(0.5 + 0.5 * sin(phase * 0.5), 1.6);
    float front = pow(0.5 + 0.5 * sin(phase * 3.0), 16.0) * burst;
    float halo = pow(0.5 + 0.5 * sin(phase * 3.0), 2.0) * burst;
    float reach = exp(-r * 0.03);
    // Light picks out the grain of the rock as it passes.
    col += (uAmber * front * 1.1 + uAmber * halo * (0.1 + 0.32 * g)) * reach;
    // A lit seam along the top of each layer.
    float seam = exp(-max(0.0, uTop + vTopRelief - vP.y) * 13.0);
    col += mix(uColour, uAmber, 0.3) * seam * (0.35 + 0.9 * burst) * face;
    col *= smoothstep(-9.0, -3.2, vP.y) * 0.72 + 0.28;
    gl_FragColor = vec4(col, 1.0);
  }`;

function Ground({ time }: { time: number }) {
  const meshes = useMemo(
    () =>
      LAYERS.map(({ top, colour }, i) => {
        const shape = new THREE.Shape();
        const lower = LAYERS[i + 1];
        const steps = 70;
        const at = (k: number) => -HALF + (2 * HALF * k) / steps;
        for (let k = 0; k <= steps; k++) shape[k ? 'lineTo' : 'moveTo'](at(k), top + relief(i, at(k)));
        for (let k = steps; k >= 0; k--) shape.lineTo(at(k), lower ? lower.top + relief(i + 1, at(k)) : FLOOR);
        const g = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false });
        g.translate(0, 0, -DEPTH);
        const m = new THREE.ShaderMaterial({
          vertexShader: VERT,
          fragmentShader: FRAG,
          uniforms: { uTime: { value: 0 }, uLayer: { value: i }, uTop: { value: top }, uColour: { value: new THREE.Color(colour) }, uAmber: { value: new THREE.Color(AMBER) } },
        });
        return new THREE.Mesh(g, m);
      }),
    [],
  );
  meshes.forEach((m) => (m.material.uniforms.uTime!.value = time));
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

/** Where vibration leaves the ground, as x and z: four points, like four feet. */
const CONTACTS: [number, number][] = [[-2.2, -0.9], [-0.75, -2.4], [0.7, -0.9], [2.2, -2.2]];
/** Where the paths meet before running on together. */
const HUB = new THREE.Vector3(0.75, 3.55, -1.6);
const FIBRES = 11;
const TAIL = 12;
/** Seconds between pulses, and how long one takes to climb. */
const BEAT = 2.7;
const CLIMB = 1.9;

/** Bundles of fine fibres: loose at the ground, drawn together at the hub, then fanning out above it. */
function fibres() {
  return CONTACTS.flatMap(([x, z], c) =>
    Array.from({ length: FIBRES }, (_, i) => {
      const r = (k: string) => random(`fibre${c}-${i}${k}`) - 0.5;
      const a = (i / FIBRES) * Math.PI * 2;
      const at = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz);
      const curve = new THREE.CatmullRomCurve3([
        at(x + Math.cos(a) * 0.42, 0.02, z + Math.sin(a) * 0.42),
        at(x + Math.cos(a) * 0.2, 0.45 + r('p') * 0.1, z + Math.sin(a) * 0.2),
        at(x + r('q') * 0.16, 1.15, z + r('r') * 0.16),
        at(x + (HUB.x - x) * 0.3 + r('s') * 0.22, 2.1, z + (HUB.z - z) * 0.35 + r('t') * 0.2),
        at(x + (HUB.x - x) * 0.78 + r('u') * 0.24, 2.95 + r('v') * 0.14, z + (HUB.z - z) * 0.8),
        at(HUB.x + r('w') * 0.2, HUB.y + r('x') * 0.18, HUB.z),
        at(HUB.x + r('y') * 1.1 + (c - 1.5) * 0.12, HUB.y + 0.95, HUB.z + r('z') * 0.6),
        at(HUB.x + r('y') * 3.6 + (c - 1.5) * 0.3, HUB.y + 2.1 + r('o') * 0.7, HUB.z + r('z') * 1.4),
      ]);
      return { curve, delay: random(`fibre${c}-${i}d`) * 0.35 };
    }),
  );
}

function Nerves({ time }: { time: number }) {
  const { paths, lines, pulses, dot, colourAt } = useMemo(() => {
    const [amber, pale, cyan] = [new THREE.Color(AMBER), new THREE.Color('#FFE3B0'), new THREE.Color(CYAN)];
    // Warm at the ground, cool once it has become a nerve signal.
    const colourAt = (u: number) => (u < 0.5 ? amber.clone().lerp(pale, u * 0.7) : amber.clone().lerp(pale, 0.35).lerp(cyan, Math.min(1, (u - 0.5) * 3)));
    const paths = fibres();
    const lines = paths.map(({ curve }, i) => {
      const [rings, sides] = [90, 5];
      const g = new THREE.TubeGeometry(curve, rings, 0.009 + random(`w${i}`) * 0.008, sides);
      const colours = new Float32Array(g.attributes.position!.count * 3);
      for (let v = 0; v < colours.length / 3; v++) colourAt(Math.floor(v / (sides + 1)) / rings).toArray(colours, v * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      return g;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(paths.length * TAIL * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(paths.length * TAIL * 3), 3));
    const dot = dotTexture();
    const pulses = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.2, map: dot, vertexColors: true, ...additive }));
    pulses.frustumCulled = false;
    return { paths, lines, pulses, dot, colourAt };
  }, []);
  const [pos, col] = [pulses.geometry.attributes.position!, pulses.geometry.attributes.color!];
  const since = (delay: number) => (((time - delay) % BEAT) + BEAT) % BEAT;
  let n = 0;
  for (const { curve, delay } of paths)
    for (let tail = 0; tail < TAIL; tail++) {
      const u = since(delay) / CLIMB - tail * 0.011;
      const p = curve.getPointAt(Math.max(0, Math.min(1, u)));
      const c = colourAt(Math.max(0, Math.min(1, u)));
      const glow = u < 0 || u > 1 ? 0 : (1 - tail / TAIL) ** 1.4 * 0.5 * Math.min(1, (1 - u) * 6);
      pos.setXYZ(n, p.x, p.y, p.z);
      col.setXYZ(n++, c.r * glow, c.g * glow, c.b * glow);
    }
  pos.needsUpdate = col.needsUpdate = true;
  // The hub flares as the pulses arrive together.
  const arrival = Math.exp(-(((since(0.18) - CLIMB * 0.68) / 0.3) ** 2));
  return (
    <>
      {lines.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshBasicMaterial vertexColors opacity={0.42} {...additive} />
        </mesh>
      ))}
      <sprite position={HUB} scale={2 + arrival * 1.2}>
        <spriteMaterial map={dot} color="#BFEFFF" opacity={0.22 + 0.6 * arrival} {...additive} />
      </sprite>
      {CONTACTS.map(([x, z], i) => (
        <group key={i} position={[x, 0.07, z]}>
          {[0, 1, 2].map((k) => {
            const u = (since(0) / BEAT + k / 3) % 1;
            return (
              <mesh key={k} rotation={[-Math.PI / 2, 0, 0]} scale={0.15 + u * 0.95}>
                <ringGeometry args={[0.92, 1, 64]} />
                <meshBasicMaterial color={AMBER} opacity={(1 - u) * 0.6} side={THREE.DoubleSide} {...additive} />
              </mesh>
            );
          })}
          <sprite scale={[1.7, 0.8, 1]}>
            <spriteMaterial map={dot} color={AMBER} opacity={0.3 + 0.5 * Math.exp(-since(0) * 1.6)} {...additive} />
          </sprite>
        </group>
      ))}
      <primitive object={pulses} />
    </>
  );
}

export function SeismicStrata({ frames, labels = true }: { frames: number; labels?: boolean }) {
  const frame = useCurrentFrame();
  const t = frame / Math.max(1, frames - 1);
  const ease = interpolate(t, [0, 1], [0, 1], { easing: Easing.inOut(Easing.sin), extrapolateRight: 'clamp' });
  const time = 6 + frame / 30;
  const camera = useMemo(() => new THREE.PerspectiveCamera(34, 1080 / 1920, 0.1, 200), []);
  // Open on the nerve paths, then sink towards the earthquake's waves.
  const yaw = 0.3 - ease * 0.5;
  const y = 0.55 - ease * 1.5;
  camera.position.set(Math.sin(yaw) * 19.5, y + 3.2, Math.cos(yaw) * 19.5);
  camera.lookAt(0, y - 1.7, -1.5);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(#070D14, #0E1E2B 34%, #1A2A33 46%, #0A1016 60%)' }}>
      <ThreeCanvas width={1080} height={1920} camera={camera} gl={{ alpha: true }}>
        <Ground time={time} />
        <Nerves time={time} />
      </ThreeCanvas>
      <AbsoluteFill style={{ background: 'linear-gradient(transparent 52%, rgba(5,9,13,.55) 68%, rgba(5,9,13,.8))' }} />
      {labels && (
        <>
          <Label x={64} y={210} colour={CYAN} opacity={during(t, 0.05, 0.56)} big="ස්නායු සංඥා">
            පාදයෙන් ඉහළට
          </Label>
          <Label x={64} y={905} colour={AMBER} opacity={during(t, 0.62, 1)} big="භූ කම්පන තරංග">
            පොළොව යටින්
          </Label>
        </>
      )}
    </AbsoluteFill>
  );
}
