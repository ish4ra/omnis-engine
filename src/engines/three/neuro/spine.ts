// The spinal column from the first neck bone to the middle of the back.
import * as THREE from 'three';
import { ball, bar, blend, carve, sculpt } from '../blood/implicit.ts';

const CURVE = new THREE.CatmullRomCurve3(
  ([[-0.34, -1.85], [-0.37, -2.3], [-0.22, -3.1], [-0.12, -3.95], [-0.22, -4.9], [-0.55, -6], [-0.9, -7.2], [-1.08, -8.5], [-1.05, -9.8], [-0.95, -11]] as const).map(([x, y]) => new THREE.Vector3(x, y, 0)),
  false,
  'centripetal',
);
CURVE.arcLengthDivisions = 800;
export const CORD_LENGTH = CURVE.getLength();

/** A place on the cord, with the directions that matter there. */
export function cordAt(along: number) {
  const u = Math.min(1, Math.max(0, along / CORD_LENGTH));
  const p = CURVE.getPointAt(u);
  const down = CURVE.getTangentAt(u);
  const side = new THREE.Vector3(0, 0, 1);
  return { p, down, side, front: new THREE.Vector3().crossVectors(side, down).normalize() };
}

/** Distance down the cord to each bone: seven in the neck, then eight in the back. */
export const LEVELS = (() => {
  const out: number[] = [];
  for (let i = 0, at = 0.62; i < 15; i++, at += 0.5 + i * 0.012) out.push(at);
  return out;
})();
const gap = (i: number) => (LEVELS[i + 1] ?? LEVELS[i]! + 0.66) - LEVELS[i]!;
/** Nerves leave through the space under each bone. */
export const nerveAt = (i: number) => LEVELS[i]! + gap(i) * 0.5;

/** The matrix that stands a bone upright on the cord. */
export function seat(along: number, scale: number, out = new THREE.Matrix4()) {
  const { p, down, side, front } = cordAt(along);
  return out.makeBasis(front.multiplyScalar(scale), down.clone().negate().multiplyScalar(scale), side.multiplyScalar(scale)).setPosition(p);
}
export const boneScale = (i: number) => gap(i) / 0.56;

const smoothMax = (a: number, b: number, k: number) => -blend(-a, -b, k);
/** One vertebra around the cord, which runs through the origin. Thoracic bones have a long spine that points down. */
export function vertebra(thoracic: boolean) {
  const tip = thoracic ? [-0.84, -0.46, 0] : [-0.7, -0.16, 0];
  return sculpt(
    (x, y, z) => {
      const s = Math.abs(z);
      const waist = 0.035 * Math.cos(Math.min(1, Math.abs(y) / 0.2) * Math.PI);
      let d = smoothMax(Math.hypot((x - 0.45) / 0.84, z) - 0.35 + waist, Math.abs(y) - 0.175, 0.05);
      const arch = Math.hypot((Math.hypot(x, z * 0.92) - 0.245) * 0.95, y * 0.62) - 0.058;
      d = blend(d, arch, 0.05);
      // Side wings with a knob where muscle holds on.
      d = blend(d, bar(x, y, s, [-0.02, 0.01, 0.24], [-0.14, 0.05, 0.6], 0.07, 0.05), 0.06);
      d = blend(d, ball(x + 0.15, y - 0.05, s - 0.62, 0.075), 0.05);
      // Joints that meet the bones above and below.
      d = blend(d, bar(x, y, s, [-0.1, -0.2, 0.25], [-0.07, 0.2, 0.23], 0.06, 0.065), 0.05);
      d = blend(d, bar(x, y, z * 1.35, [-0.24, 0, 0], tip, 0.08, 0.055), 0.07);
      if (!thoracic) d = blend(d, ball(x - tip[0]!, y - tip[1]!, s - 0.05, 0.065), 0.05);
      // The canal stays open for the cord.
      return carve(d, Math.hypot(x, z) - 0.17, 0.03);
    },
    [-1.0, -0.62, -0.76],
    [0.84, 0.34, 0.76],
    0.032,
  );
}
export function disc() {
  const shape = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12 - 0.5) * Math.PI;
    return new THREE.Vector2(0.27 + 0.055 * Math.cos(a), 0.062 * Math.sin(a));
  });
  return new THREE.LatheGeometry([new THREE.Vector2(0, -0.062), ...shape, new THREE.Vector2(0, 0.062)], 40).scale(0.84, 1, 1).translate(0.45, 0, 0);
}
