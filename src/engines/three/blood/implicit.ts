// Sculpting by formula: a shape is a distance function, and this turns it into
// one smooth mesh (surface nets). Used for proteins, clot, heart and kidneys.
import * as THREE from 'three';

export type Shape = (x: number, y: number, z: number) => number;

/** Joins two shapes with a soft seam of width k. */
export const blend = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Cuts b out of a, leaving a soft edge. */
export const carve = (a: number, b: number, k: number) => -blend(-a, b, k);
export const ball = (x: number, y: number, z: number, r: number) => Math.hypot(x, y, z) - r;
export const egg = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const k = Math.hypot(x / a, y / b, z / c);
  const g = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
  return g < 1e-6 ? -Math.min(a, b, c) : (k * (k - 1)) / g;
};
/** A round bar between two points, with a radius at each end. */
export const bar = (x: number, y: number, z: number, a: readonly number[], b: readonly number[], r1: number, r2: number) => {
  const [dx, dy, dz] = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
  const [px, py, pz] = [x - a[0]!, y - a[1]!, z - a[2]!];
  const h = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(px - dx * h, py - dy * h, pz - dz * h) - (r1 + (r2 - r1) * h);
};
/** A bent pipe through several points. */
export const pipe = (x: number, y: number, z: number, points: readonly (readonly number[])[], radii: readonly number[]) => {
  let d = Infinity;
  for (let i = 1; i < points.length; i++) d = Math.min(d, bar(x, y, z, points[i - 1]!, points[i]!, radii[i - 1]!, radii[i]!));
  return d;
};

export function sculpt(shape: Shape, min: [number, number, number], max: [number, number, number], step: number) {
  const n = [0, 1, 2].map((a) => Math.ceil((max[a]! - min[a]!) / step) + 1) as [number, number, number];
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const field = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) field[at(i, j, k)] = shape(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  const id = new Int32Array(field.length).fill(-1);
  const [pos, index]: [number[], number[]] = [[], []];
  // One point per cell that the surface crosses, at the mean of its crossings.
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        let [c, x, y, z] = [0, 0, 0, 0];
        const edge = (i1: number, j1: number, k1: number, i2: number, j2: number, k2: number) => {
          const [a, b] = [field[at(i + i1, j + j1, k + k1)]!, field[at(i + i2, j + j2, k + k2)]!];
          if (a < 0 === b < 0) return;
          const t = a / (a - b);
          c++;
          x += i1 + (i2 - i1) * t;
          y += j1 + (j2 - j1) * t;
          z += k1 + (k2 - k1) * t;
        };
        for (const [p, q] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
          edge(0, p, q, 1, p, q);
          edge(p, 0, q, p, 1, q);
          edge(p, q, 0, p, q, 1);
        }
        if (!c) continue;
        id[at(i, j, k)] = pos.length / 3;
        pos.push(min[0] + (i + x / c) * step, min[1] + (j + y / c) * step, min[2] + (k + z / c) * step);
      }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, b, c, d);
    else index.push(a, b, c, b, d, c);
  };
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const here = field[at(i, j, k)]! < 0;
        if (here !== field[at(i + 1, j, k)]! < 0) quad(id[at(i, j - 1, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i, j - 1, k)]!, id[at(i, j, k)]!, !here);
        if (here !== field[at(i, j + 1, k)]! < 0) quad(id[at(i - 1, j, k - 1)]!, id[at(i - 1, j, k)]!, id[at(i, j, k - 1)]!, id[at(i, j, k)]!, !here);
        if (here !== field[at(i, j, k + 1)]! < 0) quad(id[at(i - 1, j - 1, k)]!, id[at(i, j - 1, k)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, !here);
      }
  const normal = new Float32Array(pos.length);
  const e = step * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i]!, pos[i + 1]!, pos[i + 2]!];
    const g = [shape(x + e, y, z) - shape(x - e, y, z), shape(x, y + e, z) - shape(x, y - e, z), shape(x, y, z + e) - shape(x, y, z - e)];
    const l = Math.hypot(g[0]!, g[1]!, g[2]!) || 1;
    normal.set([g[0]! / l, g[1]! / l, g[2]! / l], i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(index);
  return g;
}
