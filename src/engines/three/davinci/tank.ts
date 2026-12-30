// Scene 3: the armoured car of about 1487. The riveted shell splits and slides
// apart, and shows the cranked gears that turn all four wheels together.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../blood/noise.ts';
import type { World } from '../blood/world.ts';
import { beam, dust } from './air.ts';
import { lantern, meshTurn, pitchRadius } from './gears.ts';
import { at, Kit, Workshop } from './kit.ts';
import { makePhase, type Finish } from './materials.ts';
import { sheet } from './parchment.ts';
import { addAxle, addGear, band, bolt, rivet, rod, timber, turned, V } from './parts.ts';
import { addWorkshop, makeStage } from './set.ts';

const R = 3.25;
/** The sloping roof from eaves to turret: radius and height, slightly domed like a turtle's back. */
const roof = (v: number) => ({ r: lerp(R + 0.12, 0.74, v) + 0.34 * Math.sin(v * Math.PI), y: 1.62 + 2.05 * v });
const SECTORS = 24;

/** One tapered board following the roof, centred on angle 0. lift raises it off the surface, for straps. */
function board(half: (v: number) => number, thick: number, lift: number, from = 0, to = 1, steps = 14) {
  const pos: number[] = [];
  const along: number[] = [];
  const alongN: number[] = [];
  const index: number[] = [];
  const e = 1e-3;
  let run = 0;
  let last = roof(from);
  for (let i = 0; i <= steps; i++) {
    const v = lerp(from, to, i / steps);
    const p = roof(v);
    run += Math.hypot(p.r - last.r, p.y - last.y);
    last = p;
    const [a, b] = [roof(v - e), roof(v + e)];
    const s = Math.hypot(b.r - a.r, b.y - a.y);
    const [nr, ny] = [(b.y - a.y) / s, -(b.r - a.r) / s];
    const w = half(v);
    const worn = Math.min(0.018, w * 0.4);
    // Round the section: inside, side, bevel, outside, bevel, side.
    const section = [[-w, 0], [w, 0], [w, 0], [w, thick - worn], [w, thick - worn], [w - worn, thick], [w - worn, thick], [-w + worn, thick], [-w + worn, thick], [-w, thick - worn], [-w, thick - worn], [-w, 0]] as const;
    for (const [z, d] of section) {
      // Boards on a round roof lie on the circle, so both edges drop back a little.
      const r = p.r + nr * (d + lift);
      pos.push(Math.sqrt(Math.max(0.01, r * r - z * z)), p.y + ny * (d + lift), z);
      along.push(z, run, d);
      alongN.push(0, 0, 1);
    }
  }
  const n = 12;
  for (let i = 0; i < steps; i++)
    for (let f = 0; f < n; f += 2) {
      const [a, b] = [i * n + f, i * n + f + 1];
      index.push(a, a + n, b, b, a + n, b + n);
    }
  for (const [i, flip] of [[0, false], [steps, true]] as const) {
    const base = pos.length / 3;
    for (const k of [0, 2, 4, 6, 8, 10]) {
      const o = (i * n + k) * 3;
      pos.push(pos[o]!, pos[o + 1]!, pos[o + 2]!);
      along.push(along[o]!, along[o + 1]!, along[o + 2]!);
      alongN.push(0, 0, 1);
    }
    for (let k = 1; k < 5; k++) index.push(...(flip ? [base, base + k + 1, base + k] : [base, base + k, base + k + 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 3));
  g.setAttribute('alongN', new THREE.Float32BufferAttribute(alongN, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** Where a rivet stands on the roof: along v, turned to face outwards. */
const onRoof = (v: number, angle: number, lift: number, across = 0) => {
  const [p, a, b] = [roof(v), roof(v - 1e-3), roof(v + 1e-3)];
  const slope = Math.atan2(b.y - a.y, a.r - b.r); // 0 is flat
  const [nr, ny] = [Math.sin(slope), Math.cos(slope)];
  return at(0, 0, 0, 0, angle).multiply(at(p.r + nr * lift, p.y + ny * lift, across, 0, 0, -slope));
};

const barrel = () => turned([[0.075, 0.95], [0.075, 1.52], [0.105, 1.56], [0.165, 1.55], [0.178, 1.5], [0.178, 1.45], [0.15, 1.41], [0.132, 1.36], [0.14, 1.0], [0.162, 0.98], [0.162, 0.92], [0.146, 0.9], [0.16, 0.42], [0.186, 0.4], [0.186, 0.32], [0.168, 0.3], [0.182, 0], [0.2, -0.03], [0.17, -0.1], [0.07, -0.14], [0.05, -0.2], [0.075, -0.26], [0.04, -0.33], [0, -0.34]], 32);

/** Half of the shell, on the side of +x. Turned half a circle, it is also the other half. */
function shellHalf(shop: Workshop) {
  const kit = new Kit(3);
  const step = (Math.PI * 2) / SECTORS;
  const wide = (v: number) => (roof(v).r * step) / 4 - 0.008;
  const plank = board(wide, 0.12, 0);
  const strap = board((v) => lerp(0.085, 0.05, v), 0.035, 0.12);
  const rib = board(() => 0.055, 0.16, -0.17, 0.02, 0.97);
  const edge = board((v) => lerp(0.07, 0.05, v), 0.19, -0.03);
  const nail = rivet(0.03);
  const half = SECTORS / 2;
  for (let i = 0; i < half; i++) {
    // +y turns run from +x towards -z, so angles are measured the same way throughout.
    const mid = -Math.PI / 2 + (i + 0.5) * step;
    for (const s of [-1, 1]) kit.add('oak', plank, at(0, 0, 0, 0, mid + (s * step) / 4));
    if (i > 0) {
      const a = -Math.PI / 2 + i * step;
      kit.add('bronze', strap, at(0, 0, 0, 0, a), i % 2 === 0).add('oakDark', rib, at(0, 0, 0, 0, a), false);
      for (let k = 0; k < 13; k++) for (const z of [-1, 1]) kit.add('brass', nail, onRoof(0.03 + k * 0.077, a, 0.152, z * lerp(0.052, 0.028, k / 12)), false);
    }
  }
  // The cut edges: heavy bronze, bolted.
  for (const s of [-1, 1]) {
    const a = s * (Math.PI / 2 - 0.022);
    kit.add('bronze', edge, at(0, 0, 0, 0, a));
    for (let k = 0; k < 16; k++) kit.add('brass', nail, onRoof(0.03 + k * 0.062, a, 0.158), false);
  }
  const hoop = (radius: number, y: number, h: number, thick: number, kind: Finish, slope = 0) => kit.add(kind, band(radius, h, thick, -Math.PI / 2, Math.PI / 2, slope), at(0, y, 0));
  // Bands across the roof, lying on its slope.
  for (const v of [0.05, 0.36, 0.68, 0.965]) {
    // Set out from the surface, across it, so the band beds down on the boards.
    const [p, q] = [roof(v - 0.022), roof(v + 0.022)];
    const long = Math.hypot(q.r - p.r, q.y - p.y);
    const out = 0.105;
    hoop((p.r + q.r) / 2 + ((q.y - p.y) / long) * out, (p.y + q.y) / 2 + ((p.r - q.r) / long) * out, (0.2 * (q.y - p.y)) / long, 0.06, 'bronze', (q.r - p.r) / (q.y - p.y));
    const n = Math.round(roof(v).r * 9);
    for (let k = 0; k < n; k++) kit.add('brass', nail, onRoof(v, -Math.PI / 2 + ((k + 0.5) / n) * Math.PI, 0.15), false);
  }
  // The upright wall under the eaves, with a port for every cannon.
  const guns = 9;
  const span = Math.PI / guns;
  hoop(R - 0.05, 1.56, 0.14, 0.14, 'bronze');
  hoop(R - 0.05, 0.72, 0.16, 0.16, 'bronze');
  hoop(R + 0.02, 0.6, 0.1, 0.03, 'iron');
  const gun = barrel();
  const slat = timber(0.27, 0.72, 0.11, 0.012);
  const cheek = timber(0.09, 1.0, 0.24, 0.02);
  for (let i = 0; i < guns; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * span;
    const turn = at(0, 0, 0, 0, a);
    const put = (kind: Finish, g: THREE.BufferGeometry, m: THREE.Matrix4, draw = true) => kit.add(kind, g, turn.clone().multiply(m), draw);
    // Lies along the radius, muzzle outwards, and lifts very slightly.
    put('brass', gun, at(R - 1.02, 1.12, 0, 0, 0, -Math.PI / 2 + 0.035));
    // The bore is dark all the way down.
    put('ironDark', rod(0.078, 0.02), at(R - 1.02 + 1.3, 1.12 + 0.046, 0, 0, 0, -Math.PI / 2), false);
    for (const s of [-1, 1]) {
      put('oakDark', cheek, at(R - 0.9, 1.0, s * 0.24, 0, 0, Math.PI / 2 - 0.06));
      put('bronze', timber(0.09, 0.62, 0.13, 0.015), at(R + 0.08, 1.12, s * 0.27));
      put('bronze', timber(0.09, 0.62, 0.13, 0.015), at(R + 0.08, 1.12 + s * 0.27, 0, Math.PI / 2));
      for (const y of [-0.27, 0, 0.27]) put('brass', bolt(0.03), at(R + 0.125, 1.12 + y, s * 0.27, 0, 0, -Math.PI / 2), false);
    }
    put('iron', rod(0.035, 0.62), at(R - 0.86, 1.12, 0, Math.PI / 2));
    for (const s of [-1, 1]) put('oak', slat, at(R + 0.0, 1.13, s * 0.437, 0, Math.PI / 2 - s * 0.13));
  }
  const nails = 66;
  for (let k = 0; k < nails; k++) {
    const a = -Math.PI / 2 + ((k + 0.5) / nails) * Math.PI;
    for (const [r, y] of [[R + 0.09, 1.56], [R + 0.11, 0.72]] as const) kit.add('brass', nail, at(0, 0, 0, 0, a).multiply(at(r, y, 0, 0, 0, -Math.PI / 2)), false);
  }
  // The gun deck inside, laid as wedges.
  const wedge = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(2.15, -0.2), new THREE.Vector2(R - 0.08, -0.31), new THREE.Vector2(R - 0.08, 0.31), new THREE.Vector2(2.15, 0.2)]), { depth: 0.09, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }).rotateX(Math.PI / 2);
  for (let i = 0; i < 16; i++) kit.add('oakPale', wedge, at(0, 0.8, 0, 0, -Math.PI / 2 + ((i + 0.5) / 16) * Math.PI));
  // The lookout turret: a slotted drum under its own pointed cap.
  const top = roof(1).y;
  const drum = band(0.62, 0.1, 0.12, -Math.PI / 2, Math.PI / 2);
  kit.add('bronze', drum, at(0, top + 0.04, 0)).add('bronze', drum, at(0, top + 0.62, 0));
  for (let i = 0; i < 7; i++) kit.add('oak', timber(0.13, 0.54, 0.09, 0.012), at(0, 0, 0, 0, -Math.PI / 2 + ((i + 0.5) / 7) * Math.PI).multiply(at(0.67, top + 0.33, 0, 0, Math.PI / 2)));
  const cap = new THREE.LatheGeometry([[0.96, 0], [0.98, 0.05], [0.9, 0.12], [0.62, 0.32], [0.36, 0.6], [0.13, 0.98], [0.1, 1.02], [0.16, 1.1], [0.17, 1.17], [0.1, 1.26], [0.03, 1.32], [0.018, 1.62], [1e-4, 1.64]].map(([r, y]) => new THREE.Vector2(r, y)), 28, 0, Math.PI);
  kit.add('bronze', cap, at(0, top + 0.68, 0));
  for (let k = 0; k < 11; k++) kit.add('brass', nail, at(0, 0, 0, 0, -Math.PI / 2 + ((k + 0.5) / 11) * Math.PI).multiply(at(0.9, top + 0.8, 0, 0, 0, -0.9)), false);
  return kit.build(shop);
}

const AX = 1.5;
const AY = 1.1;
const M = 0.0864;
const [BIG, SMALL] = [22, 16];
const reach = pitchRadius(BIG, M) + pitchRadius(SMALL, M);
const CY = AY + Math.sqrt(reach * reach - AX * AX);
const TRAIN = [1.22, -1.22] as const;

function spikedWheel(kit: Kit, m: THREE.Matrix4) {
  const put = (k: Finish, g: THREE.BufferGeometry, p: THREE.Matrix4, draw = true) => kit.add(k, g, m.clone().multiply(p), draw);
  const r = 0.86;
  // Felloes, iron tyre, spokes, nave.
  const rim = new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2, false);
  rim.holes.push(new THREE.Path().absarc(0, 0, r - 0.2, 0, Math.PI * 2, true));
  put('oak', new THREE.ExtrudeGeometry(rim, { depth: 0.22, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 48 }).translate(0, 0, -0.11), at());
  put('iron', band(r + 0.005, 0.27, 0.05, 0, Math.PI * 2), at(0, 0, 0, Math.PI / 2));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    put('oakPale', timber(0.1, r - 0.28, 0.12, 0.022), at(0, 0, 0, 0, 0, a).multiply(at(0, (r - 0.1) / 2 + 0.02, 0)));
  }
  const spike = turned([[0.065, 0], [0.06, 0.03], [0.034, 0.09], [0, 0.17]], 4);
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) put('iron', spike, at(0, 0, 0, 0, 0, ((i + (s > 0 ? 0.5 : 0)) / 20) * Math.PI * 2).multiply(at(0, r + 0.05, s * 0.07)), false);
  put('oakDark', turned([[0.07, -0.26], [0.13, -0.26], [0.17, -0.2], [0.2, -0.1], [0.2, 0.1], [0.17, 0.2], [0.13, 0.26], [0.07, 0.26]], 32), at(0, 0, 0, Math.PI / 2));
  for (const z of [-0.17, 0.17]) put('bronze', band(0.17, 0.05, 0.03, 0, Math.PI * 2), at(0, 0, z, Math.PI / 2));
}

/** Everything under the shell. drive(turn) sets the whole train from the crank's turn. */
export function tankWorks(shop: Workshop) {
  const root = new THREE.Group();
  const frame = new Kit(4);
  for (const z of [-1.62, 1.62]) frame.add('oakDark', timber(0.24, 4.5, 0.2), at(0, AY, z, 0, 0, Math.PI / 2));
  for (const x of [-2.15, -0.62, 0.62, 2.15]) frame.add('oakDark', timber(0.2, 3.5, 0.22), at(x, AY - 0.12, 0, Math.PI / 2));
  for (const x of [-AX, AX]) for (const z of [-1.62, 1.62]) {
    frame.add('bronze', timber(0.34, 0.36, 0.26, 0.03), at(x, AY, z));
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) frame.add('brass', bolt(0.03), at(x + i * 0.13, AY + j * 0.13, z + 0.13, Math.PI / 2), false);
  }
  // Two posts carry the crankshaft, and two trestles carry everything clear of the floor.
  for (const z of [-0.92, 0.3, 1.62]) {
    frame.add('oak', timber(0.22, CY - AY + 0.3, 0.16), at(0, (CY + AY) / 2 + 0.02, z));
    frame.add('bronze', band(0.1, 0.18, 0.05, 0, Math.PI * 2), at(0, CY, z, Math.PI / 2));
    for (const s of [-1, 1]) frame.add('oak', timber(0.13, 0.86, 0.12), at(s * 0.32, AY + 0.27, z, 0, 0, s * 0.72));
  }
  for (const x of [-0.62, 0.62]) {
    frame.add('oakDark', timber(0.3, 3.3, 0.2), at(x, 0.12, 0, Math.PI / 2));
    for (const z of [-1.4, 1.4]) frame.add('oakDark', timber(0.2, 0.9, 0.2), at(x, 0.55, z)), frame.add('oakDark', timber(0.14, 0.95, 0.14), at(x, 0.5, z - Math.sign(z) * 0.32, Math.sign(z) * 0.62));
  }
  // The tall mast's upper bearing.
  frame.add('oak', timber(0.2, 2.3, 0.2), at(0, 3.32, -0.62, 0, 0, Math.PI / 2));
  for (const s of [-1, 1]) frame.add('oak', timber(0.18, 2.3, 0.18), at(s * 1.05, 2.22, -0.62));
  frame.add('oak', timber(0.18, 0.8, 0.18), at(0, 3.32, -0.3, Math.PI / 2)).add('bronze', band(0.13, 0.2, 0.06, 0, Math.PI * 2), at(0, 3.32, 0));
  root.add(frame.build(shop));

  const axles = [-AX, AX].map((x, k) => {
    const kit = new Kit(10 + k);
    addAxle(kit, 0.075, 4.5);
    for (const z of TRAIN) addGear(kit, 'oak', { teeth: BIG, module: M, thick: 0.24, bore: 0.075, spokes: 6, window: [0.76, 0.32] }, at(0, 0, z), 'bronze');
    for (const z of [-1.98, 1.98]) spikedWheel(kit, at(0, 0, z));
    const g = kit.build(shop);
    g.position.set(x, AY, 0);
    root.add(g);
    return g;
  });

  const crank = new Kit(14);
  addAxle(crank, 0.07, 4.2);
  for (const z of TRAIN) addGear(crank, 'bronze', { teeth: SMALL, module: M, thick: 0.3, bore: 0.07, spokes: 5, window: [0.72, 0.36] }, at(0, 0, z), 'brass');
  const [LR, LZ] = [0.36, 0.74];
  const cage = lantern(8, LR, 0.42, 0.07);
  cage.discs.forEach((d) => crank.add('oakPale', d.g, at(0, 0, LZ + d.z)));
  cage.staves.forEach((s) => crank.add('iron', s.g, at(s.x, s.y, LZ), true));
  for (const s of [-1, 1]) {
    // Handles at each end, a quarter turn apart so that no man is ever at a dead point.
    const q = at(0, 0, 0, 0, 0, s > 0 ? 0 : Math.PI / 2);
    crank.add('iron', timber(0.1, 0.62, 0.07, 0.015), q.clone().multiply(at(0, 0.27, s * 2.08)));
    crank.add('oakPale', turned([[0, -0.22], [0.045, -0.22], [0.06, -0.12], [0.066, 0], [0.056, 0.13], [0.045, 0.22], [0, 0.22]], 20), q.clone().multiply(at(0, 0.54, s * 2.32, Math.PI / 2)));
    crank.add('iron', rod(0.022, 0.6), q.clone().multiply(at(0, 0.54, s * 2.3, Math.PI / 2)));
  }
  const shaft = crank.build(shop);
  shaft.position.set(0, CY, 0);
  root.add(shaft);

  // The capstan: a crown wheel whose pegs press on the lantern below.
  const PEGS = 16;
  const mast = new Kit(16);
  const plate = new THREE.Shape().absarc(0, 0, 1.0, 0, Math.PI * 2, false);
  for (let i = 0; i < 6; i++) {
    const [a, b] = [(i / 6) * Math.PI * 2 + 0.17, ((i + 1) / 6) * Math.PI * 2 - 0.17];
    plate.holes.push(new THREE.Path().absarc(0, 0, 0.56, a, b, false).absarc(0, 0, 0.26, b - 0.12, a + 0.12, true).closePath() as THREE.Path);
  }
  const wheelY = CY + LR + 0.36;
  mast.add('oak', new THREE.ExtrudeGeometry(plate, { depth: 0.12, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 48 }).rotateX(-Math.PI / 2), at(0, wheelY - 0.06, 0));
  mast.add('bronze', band(1.0, 0.13, 0.035, 0, Math.PI * 2), at(0, wheelY, 0));
  const peg = turned([[0, -0.34], [0.03, -0.33], [0.05, -0.28], [0.058, -0.05], [0.058, 0.14], [0.03, 0.17], [0, 0.17]], 16);
  for (let i = 0; i < PEGS; i++) mast.add('oakPale', peg, at(0, 0, 0, 0, ((i + 0.5) / PEGS) * Math.PI * 2).multiply(at(0, wheelY, LZ)));
  mast.add('oakDark', turned([[0, 2.35], [0.1, 2.35], [0.12, 2.5], [0.12, 3.5], [0.16, 3.54], [0.18, 3.66], [0.18, 3.86], [0.12, 3.92], [0, 3.94]], 28));
  for (const y of [2.42, 2.72, 3.12]) mast.add('bronze', band(0.12, 0.05, 0.025, 0, Math.PI * 2), at(0, y, 0));
  for (let i = 0; i < 2; i++) mast.add('oakPale', rod(0.05, 1.9, 0.035), at(0, 3.76, 0, Math.PI / 2, 0, (i * Math.PI) / 2));
  const capstan = mast.build(shop);
  root.add(capstan);

  const drive = (turn: number) => {
    shaft.rotation.z = turn;
    axles.forEach((a, i) => (a.rotation.z = meshTurn(turn, SMALL, BIG, Math.atan2(AY - CY, i ? AX : -AX))));
    capstan.rotation.y = -turn * (LR / LZ);
  };
  drive(0);
  return { root, drive };
}

export function tankModel(shop: Workshop) {
  const root = new THREE.Group();
  const works = tankWorks(shop);
  const [right, left] = [new THREE.Group(), new THREE.Group()];
  right.add(shellHalf(shop));
  const mirrored = shellHalf(shop);
  mirrored.rotation.y = Math.PI;
  left.add(mirrored);
  root.add(works.root, right, left);
  /** 0 is shut, 1 is wide open. Each half slides out, then leans back on its lower edge. */
  const open = (k: number) => {
    [right, left].forEach((g, i) => {
      const s = i ? -1 : 1;
      const lean = -s * 0.4 * smooth(0.25, 1, k);
      const pivot = V(s * R, 0.6);
      const p = pivot.clone().applyAxisAngle(V(0, 0, 1), lean);
      g.rotation.z = lean;
      g.position.set(s * 1.6 * smooth(0, 0.8, k) + pivot.x - p.x, pivot.y - p.y, 0);
    });
  };
  open(0);
  return { root, open, drive: works.drive };
}

export function buildTank(): World & { anchor: THREE.Vector3 } {
  const stage = makeStage({ fov: 30, fog: 0.03, reach: 7.5 });
  const { scene, camera, lens, key, rim, lamp } = stage;
  addWorkshop(stage, { back: -8.5 });
  const phase = makePhase();
  const tank = tankModel(new Workshop(phase));
  scene.add(tank.root);
  scene.add(beam(phase, [-3.4, 9.6, -7.5], [2.6, 0.2, 2.5], 0.9, 2.3, 0.2).mesh, beam(phase, [-1.4, 10, -7.5], [4.6, 0, 0.5], 0.6, 1.6, 0.14).mesh);
  scene.add(dust(phase, { centre: [0, 4, 1], box: [14, 9, 16], size: 0.032, bright: 0.9 }).mesh);
  // Its drawings lie on the boards in front of it.
  const drawings = ([['tank', 0, [-0.35, 0.05, 6.6], -0.1, 5.2], ['gears', 2, [2.9, 0.03, 4.9], 0.5, 3.4], ['tank', 3, [-3.7, 0.03, 5.0], -0.55, 3.6]] as const).map(([page, seed, p, turn, size]) => {
    const s = sheet(phase, page, seed, { size, curl: 0.02, paper: 0.42, ink: 0.85 });
    s.mesh.rotation.set(-Math.PI / 2, 0, turn);
    s.mesh.position.set(p[0], p[1] + 0.02, p[2]);
    scene.add(s.mesh);
    return s;
  });
  key.position.set(-6.5, 10, 7.5);
  rim.position.set(6, 6, -8);
  const inside = new THREE.PointLight('#FFB45E', 0, 7, 1.5);
  inside.position.set(0.1, 3.5, 0.3);
  scene.add(inside);
  const aim = V(0, 0);
  const anchor = V(0, 0, 0);
  lamp.position.set(3.4, 4.5, 6);
  lamp.intensity = 11;
  return Object.assign(stage, {
    anchor,
    update(frame: number, frames: number) {
      const t = clamp(frame / Math.max(1, frames - 1));
      const time = frame / 30;
      phase.uTime.value = time;
      // Drawn in gold, then real from the ground up.
      phase.uDraw.value = smooth(-0.06, 0.1, t);
      phase.uInk.value = 1 - smooth(0.2, 0.25, t);
      phase.uFront.value = t < 0.24 ? lerp(-0.6, 7.2, smooth(0.05, 0.23, t)) : 1e4;
      drawings.forEach((d, i) => (d.draw.value = smooth(-0.1 + 0.08 * i, 0.22 + 0.1 * i, t)));
      const k = smooth(0.3, 0.56, t);
      tank.open(k);
      // Starts gently and settles to a steady working pace.
      const spin = Math.max(0, time - 0.2 * (frames / 30));
      tank.drive(-(spin - 1.2 * (1 - Math.exp(-spin / 1.2))) * 1.25);
      inside.intensity = 22 * k;
      const yaw = lerp(-0.62, 0.52, smooth(0, 1, t));
      const away = lerp(26.5, 24, smooth(0.02, 0.3, t)) - 2.2 * smooth(0.32, 0.55, t) - 6.2 * smooth(0.55, 1, t);
      const high = lerp(0.2, 0.4, smooth(0.1, 0.6, t));
      aim.set(0, lerp(1.9, 1.5, k), 0);
      camera.position.set(Math.sin(yaw) * Math.cos(high) * away, aim.y + Math.sin(high) * away, Math.cos(yaw) * Math.cos(high) * away);
      camera.lookAt(aim);
      lens.focus = away - 1.6;
      lens.blur = 0.3;
      anchor.set(0.35, CY + 0.35, 1.3);
      if (k < 0.4) anchor.set(0.1, 4.6, 0);
    },
  });
}
