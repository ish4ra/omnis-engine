// A sculpted blood vessel, and the path that cells and cameras follow inside it.
import * as THREE from 'three';
import { fbm, ridged, smooth } from './noise.ts';
import { organic, vesselSkin, type Look, type OrganicOptions } from './organic.ts';

/** A smooth path with steady side directions, so nothing twists on the way. */
export class Path {
  readonly length: number;
  private readonly rows: { p: THREE.Vector3; t: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3 }[];
  constructor(points: [number, number, number][], steps = 360) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    curve.arcLengthDivisions = 1200;
    this.length = curve.getLength();
    const f = curve.computeFrenetFrames(steps, false);
    this.rows = Array.from({ length: steps + 1 }, (_, i) => ({ p: curve.getPointAt(i / steps), t: f.tangents[i]!, n: f.normals[i]!, b: f.binormals[i]! }));
  }
  /** Point at `along` units from the start, moved off centre by radius and angle. */
  at(along: number, radius = 0, angle = 0, out = new THREE.Vector3()) {
    const [a, b, k] = this.span(along);
    const [c, s] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    return out.lerpVectors(a.p, b.p, k).addScaledVector(a.n, c * (1 - k)).addScaledVector(b.n, c * k).addScaledVector(a.b, s * (1 - k)).addScaledVector(b.b, s * k);
  }
  forward(along: number, out = new THREE.Vector3()) {
    const [a, b, k] = this.span(along);
    return out.lerpVectors(a.t, b.t, k).normalize();
  }
  side(along: number, angle: number, out = new THREE.Vector3()) {
    const [a] = this.span(along);
    return out.set(0, 0, 0).addScaledVector(a.n, Math.cos(angle)).addScaledVector(a.b, Math.sin(angle));
  }
  private span(along: number) {
    const x = Math.min(this.rows.length - 1.001, Math.max(0, (along / this.length) * (this.rows.length - 1)));
    const i = Math.floor(x);
    return [this.rows[i]!, this.rows[i + 1]!, x - i] as const;
  }
}

/** Lengthwise pleats, soft rings of muscle and small bumps. Returns a share of the radius. */
export function wallShape(along: number, angle: number, seed: number, folds: number) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const pleat = ridged(c * 1.7 + seed, s * 1.7, along * 0.05, 3);
  const ring = fbm(c * 0.7, s * 0.7 + seed, along * 0.34, 3);
  const bump = fbm(c * 3.4, s * 3.4 - seed, along * 0.75, 3);
  return 1 - folds * (0.55 * smooth(0.1, 1, pleat) + 0.42 * ring + 0.3 * bump);
}

export type WallOptions = { radius: number; seed?: number; folds?: number; steps?: number; around?: number; from?: number; sweep?: number; scale?: (along: number, angle: number) => number };

/** An open tube. from and sweep leave part of the wall away for a cutaway. */
export function tubeWall(path: Path, { radius, seed = 1, folds = 0.16, steps = 420, around = 150, from = 0, sweep = Math.PI * 2, scale }: WallOptions) {
  const g = new THREE.BufferGeometry();
  const count = (steps + 1) * (around + 1);
  const [pos, uv, tan] = [new Float32Array(count * 3), new Float32Array(count * 2), new Float32Array(count * 3)];
  const v = new THREE.Vector3();
  for (let i = 0, k = 0; i <= steps; i++) {
    const along = (i / steps) * path.length;
    const t = path.forward(along).clone();
    for (let j = 0; j <= around; j++, k++) {
      const angle = from + (j / around) * sweep;
      path.at(along, radius * wallShape(along, angle, seed, folds) * (scale?.(along, angle) ?? 1), angle, v);
      v.toArray(pos, k * 3);
      t.toArray(tan, k * 3);
      uv[k * 2] = angle / (Math.PI * 2);
      uv[k * 2 + 1] = along / (radius * Math.PI * 2);
    }
  }
  const index = new Uint32Array(steps * around * 6);
  for (let i = 0, k = 0; i < steps; i++)
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j;
      index.set([a, a + 1, a + around + 1, a + 1, a + around + 2, a + around + 1], (k++) * 6);
    }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aTangent', new THREE.BufferAttribute(tan, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  if (sweep > 6.28) {
    // Close the seam so no line shows where the tube meets itself.
    const n = g.attributes.normal!;
    for (let i = 0; i <= steps; i++) {
      const [a, b] = [i * (around + 1), i * (around + 1) + around];
      v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return g;
}

export const WALL_SKIN = { color: '#8A1A1C', deep: '#A8140F' };

export function wallMaterial(look: Look, extra: Partial<OrganicOptions> = {}) {
  return organic(look, {
    ...WALL_SKIN,
    rough: 0.5,
    gloss: 0.7,
    through: 0.9,
    side: THREE.DoubleSide,
    skin: { map: vesselSkin(), repeat: [3, 2.2], bump: 0.28 },
    ...extra,
  });
}
