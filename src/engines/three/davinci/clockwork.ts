// A train of meshing wheels on several levels, between two pierced plates.
import * as THREE from 'three';
import { meshTurn, pitchRadius } from './gears.ts';
import { at, Kit, Workshop } from './kit.ts';
import type { Finish } from './materials.ts';
import { addAxle, addGear, bolt, ring, rod, timber, turned } from './parts.ts';

/** on: shares the axle of that wheel. from: is driven by it, lying in the direction `way`. */
export type Wheel = { teeth: number; m: number; z: number; thick: number; kind: Finish; spokes?: number; trim?: Finish } & ({ on: number } | { from: number; way: number } | { root: [number, number] });

export function clockwork(shop: Workshop, spec: Wheel[], depth: [number, number]) {
  const root = new THREE.Group();
  const centre: THREE.Vector2[] = [];
  spec.forEach((w) => {
    if ('root' in w) centre.push(new THREE.Vector2(...w.root));
    else if ('on' in w) centre.push(centre[w.on]!.clone());
    else {
      const d = pitchRadius(spec[w.from]!.teeth, spec[w.from]!.m) + pitchRadius(w.teeth, w.m);
      centre.push(centre[w.from]!.clone().add(new THREE.Vector2(Math.cos(w.way) * d, Math.sin(w.way) * d)));
    }
  });
  const wheels = spec.map((w, i) => {
    const kit = new Kit(200 + i);
    const r = pitchRadius(w.teeth, w.m);
    addGear(kit, w.kind, { teeth: w.teeth, module: w.m, thick: w.thick, bore: 0.06, spokes: w.spokes ?? 0, window: [0.82, 0.3] }, at(), w.trim ?? 'brass');
    if (r > 0.7) kit.add(w.trim ?? 'brass', ring(r * 0.42, 0.018), at(0, 0, w.thick / 2), false), kit.add(w.trim ?? 'brass', ring(r * 0.79, 0.014), at(0, 0, w.thick / 2), false);
    if (!('on' in w)) addAxle(kit, 0.06, depth[1] - depth[0] + 0.5, at(0, 0, (depth[0] + depth[1]) / 2 - w.z), 'iron');
    const g = kit.build(shop);
    g.position.set(centre[i]!.x, centre[i]!.y, w.z);
    root.add(g);
    return g;
  });
  const spin = (a: number) => {
    const turns: number[] = [];
    spec.forEach((w, i) => {
      turns.push('root' in w ? a : 'on' in w ? turns[w.on]! : meshTurn(turns[w.from]!, spec[w.from]!.teeth, w.teeth, w.way));
      wheels[i]!.rotation.z = turns[i]!;
    });
  };
  spin(0);
  return { root, spin, centre };
}

/** The works behind scene 1: eleven wheels, two bridges and an engraved ring of hours. */
export function grandClockwork(shop: Workshop) {
  const M = 0.105;
  const works = clockwork(
    shop,
    [
      { root: [0, 0], teeth: 38, m: M, z: 0, thick: 0.24, kind: 'brass', spokes: 6 },
      { on: 0, teeth: 16, m: 0.1, z: 0.42, thick: 0.26, kind: 'bronze' },
      { from: 0, way: 1.05, teeth: 14, m: M, z: 0, thick: 0.3, kind: 'bronze' },
      { on: 2, teeth: 30, m: 0.075, z: 0.44, thick: 0.18, kind: 'gold', spokes: 5, trim: 'bronze' },
      { from: 0, way: 2.72, teeth: 18, m: M, z: 0, thick: 0.28, kind: 'bronze', spokes: 5 },
      { on: 4, teeth: 34, m: 0.085, z: -0.42, thick: 0.18, kind: 'brass', spokes: 6 },
      { from: 0, way: -0.72, teeth: 22, m: M, z: 0, thick: 0.26, kind: 'oak', spokes: 5 },
      { on: 6, teeth: 26, m: 0.075, z: 0.44, thick: 0.18, kind: 'brass', spokes: 5 },
      { from: 0, way: -2.25, teeth: 26, m: M, z: 0, thick: 0.24, kind: 'brass', spokes: 6 },
      { on: 8, teeth: 12, m: 0.09, z: 0.42, thick: 0.28, kind: 'bronze' },
      { from: 3, way: 1.75, teeth: 13, m: 0.075, z: 0.44, thick: 0.24, kind: 'bronze' },
      { from: 5, way: 2.5, teeth: 14, m: 0.085, z: -0.42, thick: 0.24, kind: 'bronze' },
      { from: 9, way: -1.9, teeth: 24, m: 0.09, z: 0.42, thick: 0.18, kind: 'gold', spokes: 5, trim: 'bronze' },
    ],
    [-0.95, 0.8],
  );
  const still = new Kit(230);
  const [cx, cy] = [0, 0];
  // The engraved ring behind everything.
  const outer = new THREE.Shape().absarc(0, 0, 3.55, 0, Math.PI * 2, false);
  outer.holes.push(new THREE.Path().absarc(0, 0, 3.05, 0, Math.PI * 2, true));
  still.add('bronze', new THREE.ExtrudeGeometry(outer, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 90 }), at(cx, cy, -1.1));
  for (const r of [3.12, 3.48]) still.add('gold', ring(r, 0.016), at(cx, cy, -0.94), false);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const long = i % 10 === 0 ? 0.3 : i % 5 === 0 ? 0.2 : 0.1;
    still.add('gold', timber(i % 10 ? 0.014 : 0.035, long, 0.02, 0.003), at(cx + Math.cos(a) * (3.46 - long / 2), cy + Math.sin(a) * (3.46 - long / 2), -0.945, 0, 0, a - Math.PI / 2), i % 10 === 0);
  }
  for (let i = 0; i < 12; i++) still.add('brass', bolt(0.06), at(Math.cos(i * 0.5236 + 0.2618) * 3.3, Math.sin(i * 0.5236 + 0.2618) * 3.3, -0.94, Math.PI / 2), false);
  // Bridges carry the ends of the axles.
  const c = works.centre;
  for (const [a, b] of [[2, 6], [4, 8], [0, 2], [0, 4], [0, 6], [0, 8]] as const) {
    const [p, q] = [c[a]!, c[b]!];
    const d = q.clone().sub(p);
    still.add('iron', timber(0.2, d.length(), 0.09, 0.03), at((p.x + q.x) / 2, (p.y + q.y) / 2, -0.8, 0, 0, Math.atan2(d.y, d.x) - Math.PI / 2));
  }
  for (const i of [0, 2, 4, 6, 8]) {
    still.add('bronze', turned([[0.06, -0.09], [0.26, -0.09], [0.28, -0.05], [0.28, 0.05], [0.26, 0.09], [0.06, 0.09]], 36), at(c[i]!.x, c[i]!.y, -0.8, Math.PI / 2));
    if (i) still.add('iron', rod(0.05, 0.4), at(c[i]!.x * 1.0, c[i]!.y, -1.0, Math.PI / 2), false);
  }
  works.root.add(still.build(shop));
  return works;
}
