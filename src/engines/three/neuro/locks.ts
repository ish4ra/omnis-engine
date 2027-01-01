// The sleep lock: amber barriers around the outgoing nerves. Three jaws slide home,
// six blades close the middle, and a burst of light marks the moment.
import * as THREE from 'three';
import { clamp, easeOut, smooth, stream } from '../blood/noise.ts';
import { AMBER, glass, type Mood } from './glass.ts';

const R = 0.2;
const arc = (inner: number, outer: number, half: number, notch = 0) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, outer, -half, half, false);
  if (notch) s.absarc(0, 0, inner + notch, half * 1.0, half * 0.72, true);
  s.absarc(0, 0, inner, half * (notch ? 0.72 : 1), -half, true);
  s.closePath();
  return s;
};
const solid = (s: THREE.Shape, depth: number, bevel: number, curveSegments = 14) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments }).translate(0, 0, -depth / 2);
/** A blade hinged on the rim at the origin, reaching along -x to the middle. */
const blade = () => {
  const s = new THREE.Shape();
  s.moveTo(0.012, -0.098);
  s.quadraticCurveTo(0.03, 0, 0.012, 0.098);
  s.lineTo(-R * 0.93, 0.004);
  s.closePath();
  return solid(s, 0.018, 0.005, 5);
};

/** How far shut a barrier is, a moment after it was told to close. It overshoots, then rests. */
export const snapShut = (since: number) => (since < 0 ? 0 : Math.min(1, easeOut(since / 0.13, 2)) + 0.07 * Math.sin(Math.min(1, since / 0.3) * Math.PI) * Math.exp(-since * 9));

export type Seat = { p: THREE.Vector3; along: THREE.Vector3; level: number; turn: number };
/** For one barrier: seconds since it shut (negative before), and how far it has been released, 0 to 1. */
export type Grip = { since: number; free: number; strain: number };

const SPARKS = 22;
export function makeLocks(mood: Mood, seats: Seat[]) {
  const n = seats.length;
  // Smoked glass with light in its seams: an energy barrier, not a piece of metal.
  const smoked = (alpha: number, rimK: number, tune?: string) => glass(mood, { body: '#130D14', rim: AMBER, alpha, rimK, sharp: 2.6, polish: 0.5, litK: 0.3, instanced: true, tune });
  const seams = /* glsl */ `
    float rad = length(vL.xy), turn = atan(vL.y, vL.x);
    float inner = exp(-pow((rad - 0.184) / 0.009, 2.0)), outer = exp(-pow((rad - 0.252) / 0.008, 2.0));
    float ticks = smoothstep(0.35, 0.6, sin(turn * 44.0)) * exp(-pow((rad - 0.222) / 0.014, 2.0));
    float ends = smoothstep(0.84, 0.91, abs(turn));
    vec3 hot = vec3(1.0, 0.40, 0.03);
    float line = inner * 1.5 + outer + ticks * 0.8 + ends * 0.9;
    #ifdef LIT
      glow += hot * line * (0.35 + 4.6 * max(vLit.r, 0.0));
    #endif
    alpha = max(alpha, line * 0.8);`;
  // Each blade is a pane of amber light with a honeycomb in it.
  const pane = /* glsl */ `
    vec2 hex = vL.xy * 34.0;
    float comb = max(abs(sin(hex.x)), max(abs(sin(hex.x * 0.5 + hex.y * 0.866)), abs(sin(hex.x * 0.5 - hex.y * 0.866))));
    float halfWide = 0.098 * clamp((vL.x + 0.186) / 0.198, 0.0, 1.0);
    float rimLine = exp(-pow((halfWide - abs(vL.y)) / 0.009, 2.0));
    #ifdef LIT
      glow += vec3(1.0, 0.40, 0.03) * (rimLine * 1.4 + 0.42 * smoothstep(0.93, 1.0, comb) + 0.10) * (0.2 + 4.0 * max(vLit.r, 0.0));
    #endif
    alpha = max(alpha, rimLine * 0.85);`;
  const parts = {
    jaw: { mesh: new THREE.InstancedMesh(solid(arc(0.178, 0.262, 0.92, 0.03), 0.075, 0.008), smoked(0.66, 0.7, seams), n * 3), each: 3 },
    blade: { mesh: new THREE.InstancedMesh(blade(), smoked(0.3, 0.35, pane), n * 6), each: 6 },
    guide: { mesh: new THREE.InstancedMesh(new THREE.TorusGeometry(0.315, 0.007, 6, 72), smoked(0.4, 1.6), n), each: 1 },
    stud: { mesh: new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.026), smoked(0.9, 1.8), n * 6), each: 6 },
  };
  const group = new THREE.Group();
  for (const { mesh } of Object.values(parts)) {
    mesh.geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3));
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    group.add(mesh);
  }
  // A flat ring of light that leaves each barrier as it shuts.
  const wave = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'attribute vec3 aLit; varying vec3 vC; varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; vC = aLit; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vC; varying vec2 vU; void main() { float r = length(vU); float e = (r - 0.86) / 0.05, g = (r - 0.74) / 0.14; gl_FragColor = vec4(vC * (exp(-e * e) + 0.28 * exp(-g * g)) * step(r, 1.0), 1.0); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }),
    n,
  );
  wave.geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
  wave.frustumCulled = false;
  wave.renderOrder = 12;
  group.add(wave);

  const rnd = stream(313);
  const frames = seats.map(({ p, along }) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), along), new THREE.Vector3(1, 1, 1)));
  const sparks = Array.from({ length: n * SPARKS }, () => ({ a: rnd() * Math.PI * 2, v: 0.5 + rnd() * 1.5, lift: (rnd() - 0.5) * 1.4, size: 0.018 + rnd() ** 2 * 0.05, life: 0.35 + rnd() * 0.75 }));
  const [local, spin, slide, m, size] = [0, 1, 2, 3, 4].map(() => new THREE.Matrix4()) as [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4];
  const amber = new THREE.Color(AMBER);
  const c = new THREE.Color();
  const q = new THREE.Vector3();
  const lit = (mesh: THREE.InstancedMesh, i: number, k: number, white = 0) => (mesh.geometry.attributes.aLit as THREE.InstancedBufferAttribute).setXYZ(i, amber.r * k + white, amber.g * k + white * 0.85, amber.b * k + white * 0.55);

  return {
    group,
    sparks: n * SPARKS,
    update(grip: (level: number) => Grip, time: number, spark: (i: number, p: THREE.Vector3, colour: THREE.Color, size: number) => void) {
      seats.forEach((s, i) => {
        const { since, free, strain } = grip(s.level);
        const shut = snapShut(since) * (1 - smooth(0, 0.45, free));
        const out = 1 - shut;
        const gone = smooth(0.35, 1, free);
        const flash = since > 0 ? Math.exp(-since * 5.5) : 0;
        const hum = shut * (0.5 + 0.1 * Math.sin(time * 7 + s.level)) + strain * 0.9;
        const glow = (0.1 + hum + flash * 3.2) * (1 - gone);
        const shake = strain * 0.012 * Math.sin(time * 71 + i * 2);
        const grow = (1 - gone) * (1 + 0.1 * flash);
        local.copy(frames[i]!).multiply(size.makeScale(grow + 1e-4, grow + 1e-4, grow + 1e-4)).multiply(spin.makeRotationZ(s.turn + out * 1.15 + free * 1.4));
        for (let k = 0; k < 3; k++) {
          m.copy(local).multiply(spin.makeRotationZ((k * Math.PI * 2) / 3)).multiply(slide.makeTranslation(out * 0.15 + shake, 0, 0));
          parts.jaw.mesh.setMatrixAt(i * 3 + k, m);
          lit(parts.jaw.mesh, i * 3 + k, glow * 0.5, flash * 0.3);
        }
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 + 0.3;
          m.copy(local).multiply(spin.makeRotationZ(a)).multiply(slide.makeTranslation(R * 0.98, 0, 0)).multiply(spin.makeRotationZ(out * 1.25)).multiply(size.makeScale(0.05 + 0.95 * Math.min(1, shut), 0.25 + 0.75 * Math.min(1, shut), 1));
          parts.blade.mesh.setMatrixAt(i * 6 + k, m);
          lit(parts.blade.mesh, i * 6 + k, glow * 0.42, flash * 0.25);
          m.copy(local).multiply(spin.makeRotationZ(a - 0.2)).multiply(slide.makeTranslation(0.315, 0, 0));
          parts.stud.mesh.setMatrixAt(i * 6 + k, m);
          lit(parts.stud.mesh, i * 6 + k, 0.3 * (1 - gone) + glow * 1.5, flash);
        }
        parts.guide.mesh.setMatrixAt(i, m.copy(frames[i]!).multiply(size.makeScale(grow + 1e-4, grow + 1e-4, grow + 1e-4)));
        lit(parts.guide.mesh, i, 0.2 * (1 - gone) + glow * 0.6);
        const reach = 0.3 + 0.85 * easeOut(Math.max(0, since) / 0.6, 2.2);
        wave.setMatrixAt(i, m.copy(frames[i]!).multiply(size.makeScale(reach, reach, reach)));
        lit(wave, i, since > 0 ? 2.6 * Math.exp(-since * 5) * (1 - gone) : 0);
        for (let k = 0; k < SPARKS; k++) {
          const f = sparks[i * SPARKS + k]!;
          const age = Math.max(0, since);
          const go = 0.22 + f.v * (1 - Math.exp(-age * 2.6)) * 0.42;
          if (since > 0 && free > 0) {
            // Let go: the barrier comes apart into calm blue motes that drift upwards.
            const r = 0.18 + 0.16 * (f.v - 0.5) + 0.34 * free * f.v;
            const calm = smooth(0.1, 0.45, free) * (1 - smooth(0.55, 1, free)) * (0.4 + f.v * 0.5);
            q.set(Math.cos(f.a + free) * r, Math.sin(f.a + free) * r, f.lift * free * 0.3).applyMatrix4(frames[i]!);
            q.y += 0.35 * free * free * f.v;
            spark(i * SPARKS + k, q, c.setRGB(0.25 * calm, 1.5 * calm, 2.9 * calm), f.size * 1.5);
            continue;
          }
          const fade = since > 0 ? clamp(1 - age / f.life) ** 1.4 : 0;
          q.set(Math.cos(f.a) * go, Math.sin(f.a) * go, f.lift * (go - 0.2)).applyMatrix4(frames[i]!);
          spark(i * SPARKS + k, q, c.setRGB(3.0 * fade, 1.5 * fade, 0.28 * fade), f.size);
        }
      });
      for (const mesh of [...Object.values(parts).map((x) => x.mesh), wave]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.geometry.attributes.aLit!.needsUpdate = true;
      }
    },
  };
}
