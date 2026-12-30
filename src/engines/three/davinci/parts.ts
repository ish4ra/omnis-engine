// Small parts every machine shares: planks, bolts, barrels, wheels, ropes.
import * as THREE from 'three';
import { stream } from '../blood/noise.ts';
import { at, Kit } from './kit.ts';
import { gear, pitchRadius, type GearOptions } from './gears.ts';
import type { Finish } from './materials.ts';

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
export { V };

const memo = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => {
  const old = memo.get(key);
  if (old) return old;
  const g = make();
  memo.set(key, g);
  return g;
};

/** A squared timber with worn edges. Its grain runs along y. */
export const timber = (w: number, h: number, d: number, worn = Math.min(w, d) * 0.12) =>
  once(`t${w},${h},${d},${worn}`, () => {
    const [x, z] = [w / 2 - worn, d / 2 - worn];
    const s = new THREE.Shape([new THREE.Vector2(-x, -z), new THREE.Vector2(x, -z), new THREE.Vector2(x, z), new THREE.Vector2(-x, z)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * worn, bevelEnabled: true, bevelThickness: worn, bevelSize: worn, bevelSegments: 2, curveSegments: 1 });
    return g.translate(0, 0, -(h / 2 - worn)).rotateX(-Math.PI / 2);
  });
/** A round bar along y. */
export const rod = (r: number, h: number, r2 = r, sides = 24) => once(`r${r},${h},${r2},${sides}`, () => new THREE.CylinderGeometry(r2, r, h, sides));
export const ring = (r: number, tube: number, arc = Math.PI * 2, sides = 96) => once(`g${r},${tube},${arc},${sides}`, () => new THREE.TorusGeometry(r, tube, 14, sides, arc));
/** A shape turned on a lathe about y, from [radius, height] pairs. Sharp pairs may be repeated. */
export const turned = (points: [number, number][], sides = 48) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), sides);
/** A forged rivet or nail head standing on +y. */
export const rivet = (r: number) => once(`v${r}`, () => new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1));
export const bolt = (r: number) => once(`b${r}`, () => new THREE.CylinderGeometry(r * 0.92, r, r * 0.9, 6).translate(0, r * 0.45, 0));

/** A strip of metal bent round part of a circle about y. */
export const band = (radius: number, height: number, thick: number, from: number, to: number, slope = 0) => {
  const n = Math.max(6, Math.ceil(((to - from) / Math.PI) * 60));
  const pos: number[] = [];
  const index: number[] = [];
  // Four corners, each doubled so that every face keeps a flat edge.
  const corners = [[0, 0], [1, 0], [1, 0], [1, 1], [1, 1], [0, 1], [0, 1], [0, 0]] as const;
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    for (const [o, u] of corners) {
      const r = radius + o * thick + slope * (u - 0.5) * height;
      pos.push(Math.cos(a) * r, (u - 0.5) * height, Math.sin(a) * r);
    }
  }
  for (let i = 0; i < n; i++)
    for (let f = 0; f < 4; f++) {
      const [a, b] = [i * 8 + f * 2, i * 8 + f * 2 + 1];
      index.push(a, b, a + 8, b, b + 8, a + 8);
    }
  const cap = (i: number, flip: boolean) => {
    const base = pos.length / 3;
    for (const k of [0, 2, 4, 6]) pos.push(...pos.slice((i * 8 + k) * 3, (i * 8 + k) * 3 + 3));
    index.push(...(flip ? [base, base + 2, base + 1, base, base + 3, base + 2] : [base, base + 1, base + 2, base, base + 2, base + 3]));
  };
  cap(0, true);
  cap(n, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

/** A complete gear: toothed wheel, raised hub, collar, bolts and a key. About z. */
export function addGear(kit: Kit, kind: Finish, o: GearOptions, m: THREE.Matrix4 = at(), trim: Finish = 'brass') {
  const root = pitchRadius(o.teeth, o.module) - 1.15 * o.module;
  const bore = o.bore ?? o.module;
  const put = (k: Finish, g: THREE.BufferGeometry, p: THREE.Matrix4, draw = true) => kit.add(k, g, m.clone().multiply(p), draw);
  put(kind, gear(o), at());
  const hub = Math.max(bore * 1.9, root * (o.window?.[1] ?? 0.34) * 0.72);
  const t = o.thick;
  put(trim, turned([[bore, -t * 0.95], [hub * 0.8, -t * 0.95], [hub * 0.9, -t * 0.88], [hub, -t * 0.6], [hub, t * 0.6], [hub * 0.9, t * 0.88], [hub * 0.8, t * 0.95], [bore, t * 0.95]], 40), at(0, 0, 0, Math.PI / 2));
  for (const s of [1, -1]) {
    // Raised rim and a circle of bolts on both faces.
    put(kind, ring(root * 0.9, t * 0.1), at(0, 0, (s * t) / 2), false);
    const n = o.spokes || 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      put(trim, bolt(Math.min(o.module * 0.34, root * 0.06)), at(Math.cos(a) * root * 0.86, Math.sin(a) * root * 0.86, (s * t) / 2, (s * Math.PI) / 2), false);
    }
  }
  return kit;
}

/** An axle about z with turned collars and pinned ends. */
export function addAxle(kit: Kit, r: number, length: number, m: THREE.Matrix4 = at(), kind: Finish = 'iron') {
  const put = (k: Finish, g: THREE.BufferGeometry, p: THREE.Matrix4) => kit.add(k, g, m.clone().multiply(p));
  put(kind, rod(r, length), at(0, 0, 0, Math.PI / 2));
  for (const s of [-1, 1]) {
    put('brass', turned([[0, 0], [r * 1.7, 0], [r * 1.7, r * 0.5], [r * 1.25, r * 0.8], [r * 1.25, r * 1.1], [r * 0.6, r * 1.5], [0, r * 1.6]], 28), at(0, 0, (s * length) / 2, (s * Math.PI) / 2));
  }
  return kit;
}

/** A rope or cable whose path may change every frame. */
export class Rope {
  mesh: THREE.Mesh;
  private segments: number;
  private radius: number;
  private sides = 7;
  constructor(material: THREE.Material, segments: number, radius: number) {
    [this.segments, this.radius] = [segments, radius];
    const n = (segments + 1) * (this.sides + 1);
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'aT', 'aTn']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const index: number[] = [];
    const s = this.sides + 1;
    for (let i = 0; i < segments; i++) for (let j = 0; j < this.sides; j++) index.push(i * s + j, i * s + j + 1, (i + 1) * s + j, i * s + j + 1, (i + 1) * s + j + 1, (i + 1) * s + j);
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  /** feed slides the lay of the rope along its path, as when it is pulled. */
  follow(points: THREE.Vector3[], feed = 0) {
    const g = this.mesh.geometry;
    const [p, n, t, tn] = ['position', 'normal', 'aT', 'aTn'].map((k) => g.attributes[k] as THREE.BufferAttribute) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    // Spread evenly along the polyline, always keeping its corners.
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + points[i]!.distanceTo(points[i - 1]!));
    const all = lengths.at(-1)! || 1;
    const spot = (u: number) => {
      const d = u * all;
      let i = 1;
      while (i < points.length - 1 && lengths[i]! < d) i++;
      return points[i - 1]!.clone().lerp(points[i]!, (d - lengths[i - 1]!) / Math.max(1e-6, lengths[i]! - lengths[i - 1]!));
    };
    const line = Array.from({ length: this.segments + 1 }, (_, i) => spot(i / this.segments));
    const [dir, side, up, out] = [V(0, 0), V(0, 0), V(0, 0), V(0, 0)];
    side.set(0.31, 0.2, 0.93);
    line.forEach((c, i) => {
      dir.copy(line[Math.min(i + 1, this.segments)]!).sub(line[Math.max(i - 1, 0)]!).normalize();
      side.addScaledVector(dir, -side.dot(dir)).normalize();
      up.crossVectors(dir, side);
      for (let j = 0; j <= this.sides; j++) {
        const a = (j / this.sides) * Math.PI * 2;
        const k = i * (this.sides + 1) + j;
        out.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        n.setXYZ(k, out.x, out.y, out.z);
        p.setXYZ(k, c.x + out.x * this.radius, c.y + out.y * this.radius, c.z + out.z * this.radius);
        // Twisted strands: the texture winds round as it runs along.
        const along = (i / this.segments) * all + feed;
        t.setXYZ(k, (a / (Math.PI * 2)) * 0.25 + along * 1.4, along, 0);
        tn.setXYZ(k, 0, 0, 1);
      }
    });
    for (const x of [p, n, t, tn]) x.needsUpdate = true;
  }
}
/** Points of a hanging rope between two ends. */
export const sagging = (a: THREE.Vector3, b: THREE.Vector3, drop: number, n = 12) => Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n).add(V(0, -drop * 4 * (i / n) * (1 - i / n))));
/** Points round part of a wheel in the plane of x and y. */
export const wrap = (c: THREE.Vector3, r: number, from: number, to: number, n = 10) => Array.from({ length: n + 1 }, (_, i) => V(c.x + Math.cos(from + ((to - from) * i) / n) * r, c.y + Math.sin(from + ((to - from) * i) / n) * r, c.z));

/** A plank floor, laid in staggered rows. */
export function addFloor(kit: Kit, wide: number, deep: number, y: number, seed: number, kind: Finish = 'oakDark') {
  const rnd = stream(seed);
  const board = 0.62;
  for (let x = -wide / 2; x < wide / 2; x += board)
    for (let z = -deep / 2 - rnd() * 4; z < deep / 2; ) {
      const long = 3.5 + Math.floor(rnd() * 3);
      kit.add(kind, timber(board - 0.025, long - 0.03, 0.2, 0.018), at(x, y - 0.1 - rnd() * 0.022, z + long / 2, Math.PI / 2), false);
      for (const e of [0.16, long - 0.16]) for (const s of [-0.18, 0.18]) kit.add('ironDark', rivet(0.026), at(x + s, y, z + e), false);
      z += long;
    }
  return kit;
}

export type Surface = (u: number, v: number) => THREE.Vector3;
/** Bent plate of even thickness following a surface, with finished edges. It thickens away from `centre`. */
export function plate(f: Surface, nu: number, nv: number, thick: number, u: [number, number] = [0, 1], v: [number, number] = [0, 1], centre?: THREE.Vector3) {
  const pos: number[] = [];
  const index: number[] = [];
  const e = 1e-3;
  const point = (i: number, j: number) => [u[0] + ((u[1] - u[0]) * i) / nu, v[0] + ((v[1] - v[0]) * j) / nv] as const;
  const normal = (a: number, b: number) => {
    const n = f(a + e, b).sub(f(a - e, b)).cross(f(a, b + e).sub(f(a, b - e)));
    return n.lengthSq() < 1e-16 ? V(0, 1, 0) : n.normalize();
  };
  const [ma, mb] = point(nu / 2 + 0.3, nv / 2 + 0.3);
  const mid = f(ma, mb);
  const sign = normal(ma, mb).dot(mid.clone().sub(centre ?? V(0, mid.y, 0))) < 0 ? -1 : 1;
  const row = nv + 1;
  const count = (nu + 1) * row;
  for (const side of [1, 0])
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const [a, b] = point(i, j);
        pos.push(...f(a, b).addScaledVector(normal(a, b), side * thick * sign).toArray());
      }
  const quad = (a: number, b: number, c: number, d: number) => (sign > 0 ? index.push(a, b, c, a, c, d) : index.push(a, c, b, a, d, c));
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const k = i * row + j;
      quad(k, k + row, k + row + 1, k + 1);
      quad(count + k, count + k + 1, count + k + row + 1, count + k + row);
    }
  // The four edges have their own corners, so they stay crisp.
  const edge = (list: number[]) => {
    const base = pos.length / 3;
    for (const k of list) pos.push(...pos.slice(k * 3, k * 3 + 3), ...pos.slice((k + count) * 3, (k + count) * 3 + 3));
    for (let i = 0; i < list.length - 1; i++) quad(base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2);
  };
  edge(Array.from({ length: nu + 1 }, (_, i) => i * row));
  edge(Array.from({ length: nu + 1 }, (_, i) => (nu - i) * row + nv));
  edge(Array.from({ length: nv + 1 }, (_, j) => row - 1 - j));
  edge(Array.from({ length: nv + 1 }, (_, j) => nu * row + j));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** A rolled or beaded edge running along part of a surface. */
export const bead = (path: (t: number) => THREE.Vector3, radius: number, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => path(i / n))), n * 2, radius, 8);
/** A grooved pulley about z, with its cheeks and pin. */
export const pulley = (r: number, w: number) => turned([[r * 0.18, -w], [r, -w], [r * 1.06, -w * 0.8], [r * 1.02, -w * 0.5], [r * 0.82, -w * 0.12], [r * 0.82, w * 0.12], [r * 1.02, w * 0.5], [r * 1.06, w * 0.8], [r, w], [r * 0.18, w]], 36).rotateX(Math.PI / 2);
