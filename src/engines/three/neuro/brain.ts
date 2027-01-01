// The brain, sculpted by formula. x runs to the forehead, y up, z to one side.
// Sizes are true to each other: one unit is about five centimetres.
import * as THREE from 'three';
import { ball, bar, blend, carve, egg, pipe, sculpt } from '../blood/implicit.ts';
import { noise3, stream } from '../blood/noise.ts';

/** Where the parts that the story names sit. */
export const PLACES = {
  pons: new THREE.Vector3(-0.02, -1.02, 0),
  amygdala: new THREE.Vector3(0.46, -0.42, 0.44),
  prefrontal: new THREE.Vector3(1.38, 0.5, 0.42),
  thalamus: new THREE.Vector3(-0.05, 0.08, 0.24),
};

const rnd = stream(611);
// Waves of one length from every direction. Where their sum is zero runs a long
// winding line, and those lines fold the cortex the way growth does.
const WAVE = Array.from({ length: 15 }, () => {
  const d = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(13.6 + 2.4 * rnd());
  return [d.x, d.y, d.z, rnd() * Math.PI * 2] as const;
});
/** 1 in the floor of a groove, 0 on the crown of a fold. */
export function crease(x: number, y: number, z: number) {
  const [a, b, c] = [x + 0.13 * noise3(x * 2.1, y * 2.1, z * 2.1 + 5), y + 0.13 * noise3(x * 2.1 + 9, y * 2.1, z * 2.1), z + 0.13 * noise3(x * 2.1, y * 2.1 - 7, z * 2.1)];
  let s = 0;
  for (const [kx, ky, kz, p] of WAVE) s += Math.cos(kx * a + ky * b + kz * c + p);
  s *= 0.365;
  // Crowns are round and grooves are narrow, as if tubes were packed side by side.
  return Math.exp(-2.1 * (Math.sqrt(s * s + 0.035) - 0.187));
}

/** One smooth half, before it is folded. */
const lobes = (x: number, y: number, z: number) => {
  let d = egg(x + 0.05, y - 0.42, z - 0.56, 1.62, 1.06, 0.72);
  d = blend(d, egg(x - 0.92, y - 0.28, z - 0.48, 0.84, 0.78, 0.55), 0.3);
  d = blend(d, egg(x + 1.1, y - 0.16, z - 0.5, 0.72, 0.68, 0.54), 0.3);
  // Temporal lobe, tucked under a deep side groove.
  const temporal = blend(egg(x - 0.42, y + 0.42, z - 0.86, 0.86, 0.36, 0.38), egg(x + 0.4, y + 0.3, z - 0.82, 0.72, 0.34, 0.4), 0.2);
  d = blend(d, temporal, 0.1);
  d = carve(d, bar(x, y, z, [1.2, -0.3, 1.16], [-0.5, 0.08, 1.42], 0.07, 0.035), 0.07);
  // The flat inner wall, facing the other half.
  return carve(d, z - 0.045, 0.1);
};

export function hemisphere(step = 0.026) {
  const shape = (x: number, y: number, z: number) => {
    const d = lobes(x, y, z);
    if (Math.abs(d) > 0.2) return d;
    const shallow = z < 0.16 ? 0.55 : 1;
    return d + (0.17 * crease(x, y, z) - 0.06) * shallow;
  };
  const g = sculpt(shape, [-1.95, -0.98, -0.06], [1.9, 1.62, 1.44], step);
  const p = g.attributes.position!;
  g.setAttribute('aFold', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => 1 - crease(p.getX(i), p.getY(i), p.getZ(i))), 1));
  return g;
}

export const cerebellum = () =>
  sculpt((x, y, z) => blend(egg(x + 1.02, y + 0.82, Math.abs(z) - 0.46, 0.6, 0.42, 0.6), egg(x + 1.0, y + 0.78, z, 0.5, 0.36, 0.3), 0.1), [-1.75, -1.35, -1.2], [-0.3, -0.3, 1.2], 0.045);

/** Midbrain, the swollen pons, and the medulla tapering into the cord. */
export const brainstem = () =>
  sculpt(
    (x, y, z) => {
      const s = Math.abs(z);
      let d = pipe(x, y, z, [[-0.04, -0.2, 0], [-0.13, -0.64, 0], [-0.18, -1.02, 0], [-0.28, -1.48, 0], [-0.35, -1.98, 0]], [0.22, 0.24, 0.24, 0.185, 0.1]);
      d = blend(d, egg(x - PLACES.pons.x, y - PLACES.pons.y, z, 0.33, 0.33, 0.37), 0.1);
      d = blend(d, bar(x, y, s, [0.02, -0.72, 0.13], [0.16, -0.18, 0.36], 0.11, 0.1), 0.1);
      d = blend(d, bar(x, y, s, [-0.12, -0.98, 0.26], [-0.72, -0.86, 0.34], 0.17, 0.12), 0.1);
      d = blend(d, egg(x + 0.13, y + 1.5, s - 0.12, 0.08, 0.15, 0.07), 0.05);
      // A shallow groove down the front.
      return carve(d, bar(x, y, z, [0.36, -0.8, 0], [-0.06, -1.75, 0], 0.03, 0.03), 0.06);
    },
    [-0.95, -2.15, -0.62],
    [0.5, 0, 0.62],
    0.03,
  );

/** More points on the same bend, so a pipe shows no corners. */
const bend = (points: number[][], radii: number[], steps = 26) => {
  const c = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const at = (u: number) => { const i = Math.min(radii.length - 2, Math.floor(u * (radii.length - 1))); return radii[i]! + (radii[i + 1]! - radii[i]!) * (u * (radii.length - 1) - i); };
  return { points: Array.from({ length: steps + 1 }, (_, i) => c.getPoint(i / steps).toArray()), radii: Array.from({ length: steps + 1 }, (_, i) => at(i / steps)) };
};
/** The middle of the brain: thalamus, the arch that joins the halves, and the curled hippocampus. */
export const core = () => {
  const arch = bend([[0.62, 0.02, 0], [0.84, 0.2, 0], [0.74, 0.44, 0], [0.35, 0.6, 0], [-0.2, 0.62, 0], [-0.66, 0.46, 0], [-0.82, 0.22, 0], [-0.7, 0.08, 0]], [0.04, 0.07, 0.066, 0.056, 0.056, 0.07, 0.078, 0.035]);
  const horn = bend([[0.3, -0.44, 0.45], [0.0, -0.5, 0.55], [-0.35, -0.4, 0.58], [-0.58, -0.14, 0.46], [-0.52, 0.12, 0.3], [-0.2, 0.3, 0.14]], [0.085, 0.085, 0.072, 0.052, 0.036, 0.024]);
  return sculpt(
    (x, y, z) => {
      const s = Math.abs(z);
      let d = pipe(x, y, z * 0.34, arch.points, arch.radii);
      d = Math.min(d, egg(x - PLACES.thalamus.x, y - PLACES.thalamus.y, s - 0.23, 0.36, 0.2, 0.17));
      return Math.min(d, pipe(x, y, s, horn.points, horn.radii));
    },
    [-1.0, -0.72, -0.78],
    [1.0, 0.78, 0.78],
    0.032,
  );
};

/** An almond of packed nuclei, one on each side. */
export function amygdala() {
  const r = stream(77);
  const nuclei = Array.from({ length: 13 }, () => [(r() - 0.5) * 0.26, (r() - 0.5) * 0.16, (r() - 0.5) * 0.18, 0.045 + r() * 0.035] as const);
  return sculpt(
    (x, y, z) => nuclei.reduce((d, [a, b, c, k]) => blend(d, ball(x - a, y - b, z - c, k), 0.035), egg(x, y, z, 0.2 - 0.05 * Math.sign(x) * Math.min(1, Math.abs(x) * 5), 0.115, 0.13)),
    [-0.3, -0.24, -0.24],
    [0.3, 0.24, 0.24],
    0.017,
  );
}
