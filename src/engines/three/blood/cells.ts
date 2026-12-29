// Red blood cells: true biconcave discs, turned on a lathe from the measured
// profile of a human cell (Evans and Fung, 1972). Never spheres.
import * as THREE from 'three';
import { clamp, stream } from './noise.ts';
import { organic, type Look, type OrganicOptions } from './organic.ts';

/** Half the thickness at distance r from the centre, for a cell of radius 1. */
export const cellProfile = (r: number) => 0.5 * Math.sqrt(Math.max(0, 1 - r * r)) * (0.207 + 2.003 * r * r - 1.123 * r ** 4);

export function cellGeometry(rings = 15, around = 34) {
  const top = Array.from({ length: rings + 1 }, (_, i) => {
    // Closer together near the rim, where the curve is tightest.
    const r = Math.sin((i / rings) * (Math.PI / 2));
    return new THREE.Vector2(Math.max(1e-4, r), cellProfile(r));
  });
  const bottom = top.slice(0, -1).reverse().map((p) => new THREE.Vector2(p.x, -p.y));
  const g = new THREE.LatheGeometry([...bottom.reverse(), ...top.slice().reverse()].map((p) => p.clone()), around);
  // Exact normals from the profile: averaged facets pinch into glints at the centre.
  const [pos, normal, n] = [g.getAttribute('position'), g.getAttribute('normal'), new THREE.Vector3()];
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    const at = Math.min(r, 0.9995);
    const slope = (cellProfile(at + 4e-4) - cellProfile(Math.max(0, at - 4e-4))) / 8e-4;
    const out = r < 1e-3 ? 0 : -slope / r;
    n.set(pos.getX(i) * out, r > 0.9999 ? 0 : Math.sign(pos.getY(i)), pos.getZ(i) * out).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

export type CellSet = {
  mesh: THREE.Group;
  /** Places cell i. Dark and glow run 0 to 1. */
  place: (i: number, p: THREE.Vector3, q: THREE.Quaternion, size: number, dark?: number, glow?: number) => void;
  flush: () => void;
};

/** Radius as a share of half the frame's height: above CLOSE a cell gets the finest mesh, below FAR the lightest. */
const CLOSE = 0.13;
const FAR = 0.045;
const UNIT = new THREE.Vector3();
/** Many cells drawn at once: close ones finely turned, distant ones with fewer facets, all biconcave. */
export function makeCells(look: Look, camera: THREE.PerspectiveCamera, count: number, seed: number, options: Partial<OrganicOptions> = {}, detail: [number, number] = [15, 34]): CellSet {
  const material = organic(look, { color: '#A50D16', deep: '#C2170F', glow: '#000', rough: 0.16, gloss: 0.95, through: 1, cells: true, side: THREE.DoubleSide, ...options });
  const group = new THREE.Group();
  const sets = [[26, 72] as [number, number], detail, [Math.min(6, detail[0]), Math.min(15, detail[1])] as [number, number]].map((d) => {
    const g = cellGeometry(...d);
    const traits = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    g.setAttribute('aTraits', traits);
    const mesh = new THREE.InstancedMesh(g, material, count);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, traits, used: 0 };
  });
  const rnd = stream(seed);
  const shape = Array.from({ length: count }, () => [(rnd() - 0.35) * 0.3, rnd()] as const);
  const m = new THREE.Matrix4();
  return {
    mesh: group,
    place(i, p, q, size, dark = 0, glow = 0) {
      // All but folded away: too small to be anything but a speck of grain.
      if (size < 0.007) return;
      const seen = size / p.distanceTo(camera.position) / Math.tan((camera.fov * Math.PI) / 360);
      const set = sets[seen > CLOSE ? 0 : seen > FAR ? 1 : 2]!;
      m.compose(p, q, UNIT.setScalar(size));
      set.mesh.setMatrixAt(set.used, m);
      set.traits.setXYZW(set.used++, clamp(dark), shape[i]![0], glow, shape[i]![1]);
    },
    flush() {
      for (const set of sets) {
        set.mesh.count = set.used;
        set.mesh.visible = set.used > 0;
        set.used = 0;
        set.mesh.instanceMatrix.needsUpdate = true;
        set.traits.needsUpdate = true;
      }
    },
  };
}

/** Steady tumbling: a fixed starting pose turned about a fixed axis. */
export function makeSpin(count: number, seed: number) {
  const rnd = stream(seed);
  const rows = Array.from({ length: count }, () => ({
    axis: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
    pose: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28)),
    speed: (0.35 + rnd() * 0.9) * (rnd() < 0.5 ? -1 : 1),
  }));
  const q = new THREE.Quaternion();
  return (i: number, time: number) => {
    const s = rows[i]!;
    return q.setFromAxisAngle(s.axis, s.speed * time).multiply(s.pose);
  };
}

export type Lane = { radius: number; angle: number; offset: number; speed: number; size: number };
/**
 * Lanes for smooth laminar flow: fastest in the middle, slowest at the wall.
 * Cells in one lane share a speed, so they never run through each other.
 */
export function makeLanes(length: number, radius: number, seed: number, gap = 2.3, size = 0.62): Lane[] {
  const rnd = stream(seed);
  const out: Lane[] = [];
  for (const [k, r] of [0.2, 0.42, 0.63, 0.82].entries()) {
    const around = [2, 5, 9, 12][k]!;
    for (let a = 0; a < around; a++) {
      const lane = rnd();
      const n = Math.floor(length / gap);
      const speed = 1 - (r * 0.86) ** 2 * 0.62;
      for (let i = 0; i < n; i++) {
        if (rnd() < 0.2) continue;
        out.push({ radius: radius * (r + (rnd() - 0.5) * 0.1), angle: ((a + (rnd() - 0.5) * 0.35) / around) * Math.PI * 2, offset: ((i + lane + (rnd() - 0.5) * 0.35) / n) * length, speed, size: size * (0.88 + rnd() * 0.22) });
      }
    }
  }
  return out;
}
