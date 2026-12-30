// Scene 4: the mechanical knight of about 1495. The breastplate turns to glass
// and shows the windlass inside, pulling the cables that lift an arm and visor.
// The helmet is a machine: there is never a face in it.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../blood/noise.ts';
import type { World } from '../blood/world.ts';
import { beam, dust } from './air.ts';
import { meshTurn, pitchRadius } from './gears.ts';
import { at, Kit, Workshop } from './kit.ts';
import { makePhase, type Finish } from './materials.ts';
import { addAxle, addGear, band, bead, bolt, plate, pulley, ring, rod, Rope, timber, turned, V, wrap, type Surface } from './parts.ts';
import { addWorkshop, makeStage } from './set.ts';

const bump = (x: number, w: number) => Math.exp(-((x / w) ** 2));
/** The trunk: u is the angle from straight ahead, v runs from waist to neck. */
const trunk = (front: boolean): Surface => (u, v) => {
  const y = lerp(-1.62, 1.5, v);
  const wide = lerp(1.0, 1.52, smooth(0, 0.62, v)) - 0.62 * smooth(0.72, 1.04, v);
  const deep = (front ? lerp(0.78, 1.2, smooth(0, 0.5, v)) : lerp(0.74, 0.98, smooth(0, 0.6, v))) - 0.52 * smooth(0.66, 1.04, v);
  // A raised keel, and flutes fanning up from the waist as on armour of the 1490s.
  const fan = front ? 0.018 * Math.cos(u * 26) * smooth(0.12, 0.3, v) * (1 - smooth(0.62, 0.8, v)) * smooth(0.12, 0.3, Math.abs(u)) : 0;
  const k = 1 + fan + (front ? 0.1 * bump(u, 0.13) * (1 - 0.6 * smooth(0.7, 1, v)) : 0);
  const s = front ? 1 : -1;
  return V(Math.sin(u) * wide * k, y, s * Math.cos(u) * deep * k);
};
const reachAt = (v: number) => lerp(1.5, 0.86, smooth(0.5, 0.86, v)) ;
const cuirass = (front: boolean): Surface => (u, v) => trunk(front)(u * reachAt(v), v);

function nails(kit: Kit, path: (t: number) => THREE.Vector3, n: number, r: number, kind: Finish = 'brass') {
  for (let i = 0; i < n; i++) {
    const p = path((i + 0.5) / n);
    kit.add(kind, new THREE.SphereGeometry(r, 10, 7), at(p.x, p.y, p.z), false);
  }
}
function trimmed(kit: Kit, f: Surface, kind: Finish, r = 0.028) {
  kit.add(kind, bead((t) => f(lerp(-1, 1, t), 0), r)).add(kind, bead((t) => f(lerp(-1, 1, t), 1), r * 1.25));
  for (const s of [-1, 1]) kit.add(kind, bead((t) => f(s, t), r));
}

/** One arm, hanging along -y from the shoulder. clear leaves the working parts in view. */
function arm(shop: Workshop, clear: boolean, seed: number) {
  const metal: Finish = clear ? 'glass' : 'steel';
  const [UP, LOW] = [1.72, 1.55];
  const shoulder = new THREE.Group();
  const k = new Kit(seed);
  // Shoulder ball and frame of the upper arm.
  k.add('bronze', new THREE.SphereGeometry(0.27, 28, 20)).add('iron', rod(0.07, 0.95), at(0, 0, 0, Math.PI / 2));
  for (const z of [-0.13, 0.13]) k.add('oakPale', timber(0.12, UP - 0.42, 0.075, 0.015), at(0, -UP / 2 - 0.02, z));
  for (const y of [-0.34, -0.8, -UP + 0.3]) k.add('bronze', timber(0.2, 0.07, 0.42, 0.015), at(0, y, 0));
  for (const s of [-1, 1]) k.add('bronze', pulley(0.23, 0.06), at(0, 0, s * 0.4)).add('brass', bolt(0.06), at(0, 0, s * 0.47, (s * Math.PI) / 2), false);
  const tube = (r1: number, r2: number, y1: number, y2: number, swell: number): Surface => (u, v) => {
    const r = lerp(r1, r2, v) + swell * Math.sin(v * Math.PI);
    return V(Math.sin(u * Math.PI) * r, lerp(y1, y2, v), Math.cos(u * Math.PI) * r * 0.95);
  };
  const rere = tube(0.41, 0.35, -0.62, -1.4, 0.03);
  k.add(metal, plate(rere, 40, 10, 0.02, [-1, 1], [0, 1]), at(), !clear);
  for (const v of [0, 1]) k.add('bronze', bead((t) => rere(lerp(-1, 1, t), v), 0.026)), nails(k, (t) => rere(lerp(-1, 1, t), v ? 0.93 : 0.07).multiplyScalar(1).add(V(0, 0, 0)), 12, 0.024);
  shoulder.add(k.build(shop));

  // Overlapping plates over the shoulder; each follows the arm a little less than the one below.
  const lames = [0, 1, 2, 3].map((i) => {
    const kit = new Kit(seed + 20 + i);
    const [r1, r2, y1, y2] = [[0.004, 0.71, 0.66, 0.16], [0.69, 0.7, 0.24, -0.14], [0.66, 0.64, -0.06, -0.4], [0.61, 0.57, -0.33, -0.68]][i]! as [number, number, number, number];
    const f: Surface = (u, v) => {
      const bend = i === 0 ? Math.sin((v * Math.PI) / 2) : v + 0.12 * Math.sin(v * Math.PI);
      const r = lerp(r1, r2, i === 0 ? bend : v) + (i ? 0.03 * Math.sin(v * Math.PI) : 0) + 0.02 * bump(u, 0.1);
      const a = u * (i ? 2.0 : Math.PI);
      return V(0.05 + Math.cos(a) * r, i === 0 ? lerp(y1, y2, 1 - Math.cos((v * Math.PI) / 2)) : lerp(y1, y2, v) - 0.06 * bump(u, 0.35), Math.sin(a) * r);
    };
    kit.add('steel', plate(f, 40, 12, 0.032, [-1, 1], [0, 1], V(0, y2 - 0.1, 0)));
    kit.add('bronze', bead((t) => f(lerp(-1, 1, t), 1), 0.03));
    if (i) for (const s of [-1, 1]) kit.add('steel', bead((t) => f(s, t), 0.022));
    nails(kit, (t) => { const p = f(lerp(-0.96, 0.96, t), 0.86); return p.add(V(p.x, 0, p.z).normalize().multiplyScalar(0.035)); }, 11, 0.028);
    const g = kit.build(shop);
    shoulder.add(g);
    return g;
  });

  // Elbow: a pulley each side, a cupped guard and its wing.
  const elbow = new THREE.Group();
  elbow.position.y = -UP;
  const e = new Kit(seed + 1);
  e.add('iron', rod(0.06, 0.95), at(0, 0, 0, Math.PI / 2));
  for (const s of [-1, 1]) e.add('bronze', pulley(0.25, 0.06), at(0, 0, s * 0.36)).add('brass', bolt(0.065), at(0, 0, s * 0.45, (s * Math.PI) / 2), false);
  const cop: Surface = (u, v) => V(-0.02 - Math.cos(u * 1.25) * Math.cos(v * 1.2) * 0.47 * (1 + 0.1 * bump(v, 0.18)), Math.sin(v * 1.2) * 0.45, Math.sin(u * 1.25) * Math.cos(v * 1.2) * 0.5);
  e.add('steel', plate(cop, 28, 24, 0.03, [-1, 1], [-1, 1], V(0.3, 0, 0)));
  for (const s of [-1, 1]) e.add('bronze', bead((t) => cop(s, lerp(-1, 1, t)), 0.026)), e.add('bronze', bead((t) => cop(lerp(-1, 1, t), s), 0.026));
  // Forearm frame, cuff and plates.
  for (const z of [-0.1, 0.1]) e.add('oakPale', timber(0.1, LOW - 0.34, 0.07, 0.015), at(0, -LOW / 2 - 0.02, z));
  for (const y of [-0.38, -LOW + 0.26]) e.add('bronze', timber(0.17, 0.07, 0.34, 0.015), at(0, y, 0));
  const vam = tube(0.34, 0.215, -0.34, -1.36, 0.05);
  e.add(metal, plate(vam, 40, 12, 0.02, [-1, 1], [0, 1]), at(), !clear);
  for (const v of [0, 1]) e.add('bronze', bead((t) => vam(lerp(-1, 1, t), v), 0.024)), nails(e, (t) => vam(lerp(-1, 1, t), v ? 0.94 : 0.06), 10, 0.022);
  elbow.add(e.build(shop));
  shoulder.add(elbow);

  const wrist = new THREE.Group();
  wrist.position.y = -LOW;
  const h = new Kit(seed + 2);
  h.add('bronze', new THREE.SphereGeometry(0.12, 20, 14)).add('bronze', pulley(0.14, 0.045), at(0, 0, 0.2)).add('brass', bolt(0.04), at(0, 0, 0.25, Math.PI / 2), false);
  // Flared cuff and the plates over the back of the hand.
  const cuff: Surface = (u, v) => { const r = lerp(0.2, 0.36, Math.max(0, v) ** 1.4) + 0.014 * Math.cos(u * 30) * v; return V(Math.sin(u * Math.PI) * r, lerp(-0.1, 0.34, v), Math.cos(u * Math.PI) * r); };
  h.add('steel', plate(cuff, 48, 10, 0.022, [-1, 1], [0, 1])).add('bronze', bead((t) => cuff(lerp(-1, 1, t), 1), 0.026)).add('bronze', bead((t) => cuff(lerp(-1, 1, t), 0), 0.022));
  for (let i = 0; i < 4; i++) {
    const back: Surface = (u, v) => V(-0.04 - Math.cos(u * 1.2) * (0.15 + 0.012 * i), lerp(-0.08, -0.25, v) - i * 0.115, Math.sin(u * 1.2) * (0.225 + 0.014 * i));
    h.add('steel', plate(back, 20, 5, 0.022, [-1, 1], [0, 1], V(0.3, -0.3, 0))).add('steel', bead((t) => back(lerp(-1, 1, t), 1), 0.014), at(), false);
  }
  h.add('leather', new THREE.BoxGeometry(0.13, 0.46, 0.38), at(0, -0.32, 0), false);
  wrist.add(h.build(shop));
  // Four fingers and a thumb, each of three hollow steel joints.
  const joint = (l: number, r: number) => turned([[0.001, 0.02], [r * 0.8, 0.015], [r * 1.12, -0.01], [r * 1.12, -0.05], [r * 0.95, -0.07], [r * 0.86, -l * 0.8], [r * 0.98, -l * 0.86], [r * 0.7, -l], [0.001, -l - 0.004]], 16);
  const fingers = [0, 1, 2, 3, 4].map((i) => {
    const thumb = i === 4;
    const root = new THREE.Group();
    if (thumb) root.position.set(0.06, -0.24, 0.25), (root.rotation.x = -0.85);
    else root.position.set(-0.03, -0.55 - (i === 1 || i === 2 ? 0.03 : 0), 0.165 - i * 0.11), (root.rotation.x = -(0.09 - i * 0.06));
    const size = [0.95, 1.08, 1, 0.8, 0.95][i]!;
    const parts: THREE.Group[] = [];
    let parent = root;
    for (const [l, r] of [[0.25, 0.056], [0.19, 0.05], [0.15, 0.044]] as const) {
      const g = new Kit(seed + 40 + i).add('steel', joint(l * size, r)).add('bronze', new THREE.SphereGeometry(r * 0.72, 12, 8), at(), false).build(shop);
      parent.add(g);
      parts.push(g);
      const next = new THREE.Group();
      next.position.y = -l * size;
      g.add(next);
      parent = next;
    }
    wrist.add(root);
    return parts;
  });
  elbow.add(wrist);
  /** Angles in radians: arm out from the side, elbow bend, wrist bend, and how far the fist is closed. */
  const pose = (out: number, bend: number, hand: number, grip: number) => {
    shoulder.rotation.z = out;
    lames.forEach((l, i) => (l.rotation.z = -out * [0.9, 0.62, 0.34, 0.1][i]!));
    elbow.rotation.z = bend;
    wrist.rotation.z = hand;
    fingers.forEach((f, i) => f.forEach((g, j) => (g.rotation.z = grip * [0.75, 1.05, 0.8][j]! * (i === 4 ? 0.6 : 1) + 0.1)));
  };
  return { shoulder, elbow, wrist, pose, UP, LOW };
}

function helmet(shop: Workshop) {
  const head = new THREE.Group();
  const k = new Kit(61);
  const skullAt = (a: number, b: number, grow = 0) => {
    const x = Math.sin(a) * Math.cos(b);
    const crest = 0.1 * bump(x, 0.11) * smooth(-0.3, 0.4, b);
    return V(x * (0.7 + grow), Math.sin(b) * (0.86 + grow) + crest * Math.sin(Math.max(0, b)), Math.cos(a) * Math.cos(b) * (0.86 + grow) + crest * Math.cos(a) * Math.cos(b));
  };
  // Back and crown. The front below the brow is left open for the visor.
  const crown: Surface = (u, v) => skullAt(u * Math.PI, lerp(0.3, Math.PI / 2 - 0.001, v));
  const nape: Surface = (u, v) => { const p = skullAt(Math.PI + u * 1.9, lerp(0.32, -0.75, v)); const f = smooth(0.55, 1, v); return p.add(V(0, -0.1 * f, -0.18 * f * Math.max(0, Math.cos(u * 1.9)))); };
  k.add('steel', plate(crown, 72, 26, 0.03, [-1, 1], [0, 1], V(0, 0, 0))).add('steel', plate(nape, 48, 16, 0.03, [-1, 1], [0, 1], V(0, 0, 0)));
  k.add('bronze', bead((t) => crown(lerp(-1, 1, t), 0).multiplyScalar(1.035), 0.03, 72)).add('bronze', bead((t) => nape(lerp(-1, 1, t), 1).multiplyScalar(1.03), 0.032));
  nails(k, (t) => crown(lerp(-1, 1, t), 0.09).multiplyScalar(1.045), 26, 0.028);
  k.add('brass', bead((t) => skullAt(t < 0.5 ? 0 : Math.PI, t < 0.5 ? lerp(0.42, 1.55, t * 2) : lerp(1.55, 0.2, t * 2 - 1), 0.04), 0.022, 50));
  // Darkness, and the brass clockwork that turns the head.
  k.add('ironDark', new THREE.SphereGeometry(0.6, 28, 20), at(0, 0.05, -0.12, 0, 0, 0, [1, 1.12, 0.92]), false);
  addGear(k, 'brass', { teeth: 16, module: 0.034, thick: 0.05, bore: 0.03, spokes: 5 }, at(0.05, 0.03, 0.5));
  addGear(k, 'bronze', { teeth: 10, module: 0.034, thick: 0.06, bore: 0.025 }, at(-0.33, -0.11, 0.42));
  // Plate over the chin.
  const chin: Surface = (u, v) => { const a = u * 1.5; const r = lerp(0.78, 0.62, v); return V(Math.sin(a) * r * 0.94, lerp(-0.26, -0.98, v), Math.cos(a) * r * (1.06 + 0.14 * bump(a, 0.45) * (1 - v * 0.6)) ); };
  k.add('steel', plate(chin, 44, 14, 0.03, [-1, 1], [0, 1])).add('bronze', bead((t) => chin(lerp(-1, 1, t), 0), 0.026)).add('bronze', bead((t) => chin(lerp(-1, 1, t), 1), 0.032));
  nails(k, (t) => chin(lerp(-0.95, 0.95, t), 0.88).multiplyScalar(1.03).add(V(0, 0.02, 0)), 13, 0.026);
  head.add(k.build(shop));

  const visor = new THREE.Group();
  visor.position.set(0, 0.17, 0);
  const w = new Kit(62);
  // Two halves above and below the eye slit, drawn forward to a beak.
  const mask: Surface = (u, v) => {
    const a = u * 1.42;
    const y = lerp(0.24, -0.52, v);
    const beak = 0.34 * bump(a, 0.42) * Math.sin(Math.PI * clamp(0.12 + v * 0.72)) + 0.05 * bump(a, 0.12);
    return V(Math.sin(a) * 0.8, y, Math.cos(a) * (0.9 + 0.02 * Math.sin(v * 3.1)) + beak);
  };
  w.add('steel', plate(mask, 60, 7, 0.03, [-1, 1], [0, 0.2])).add('steel', plate(mask, 60, 20, 0.03, [-1, 1], [0.31, 1]));
  for (const v of [0, 0.2, 0.31, 1]) w.add(v === 0 || v === 1 ? 'bronze' : 'steel', bead((t) => mask(lerp(-1, 1, t), v), 0.022, 60));
  for (const s of [-1, 1]) {
    w.add('steel', plate(mask, 8, 8, 0.03, s < 0 ? [-1, -0.74] : [0.74, 1], [0.18, 0.33]));
    // Breathing holes, and the hinge.
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const p = mask(s * (0.2 + i * 0.075), 0.56 + j * 0.12 + (i % 2) * 0.05);
      const n = V(p.x * 0.9, 0, p.z).normalize();
      w.add('ironDark', new THREE.CylinderGeometry(0.02, 0.02, 0.012, 12).rotateX(Math.PI / 2), new THREE.Matrix4().compose(p.addScaledVector(n, 0.028), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n), V(1, 1, 1)), false);
    }
    w.add('bronze', turned([[0, 0], [0.15, 0], [0.15, 0.03], [0.11, 0.05], [0.07, 0.055], [0.06, 0.1], [0, 0.11]], 28), at(s * 0.79, 0, 0.12, 0, 0, (-s * Math.PI) / 2));
  }
  visor.add(w.build(shop));
  head.add(visor);
  return { head, visor };
}

const DRUMS = { m: 0.07, main: 24, side: 16, low: 12 };
/** The windlass in the chest: a main wheel, two cable drums and a spring barrel. */
function windlass(shop: Workshop) {
  const root = new THREE.Group();
  const frame = new Kit(71);
  const back = new THREE.Shape([V(-0.86, -1.42), V(0.86, -1.42), V(1.0, 0.3), V(0.62, 1.2), V(-0.62, 1.2), V(-1.0, 0.3)].map((p) => new THREE.Vector2(p.x, p.y)));
  for (const [x, y, r] of [[-0.47, -0.88, 0.2], [0.47, -0.88, 0.2], [0, 0.72, 0.24]] as const) back.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true));
  frame.add('oakDark', new THREE.ExtrudeGeometry(back, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), at(0, 0, -0.5));
  for (const s of [-1, 1]) frame.add('bronze', timber(0.1, 2.5, 0.05, 0.012), at(s * 0.83, -0.14, -0.36, 0, 0, s * -0.04)), frame.add('iron', timber(0.09, 1.95, 0.05, 0.012), at(0, s * 1.02 - 0.12, -0.36, 0, 0, Math.PI / 2));
  for (const [x, y] of [[-0.8, 0.9], [0.8, 0.9], [-0.76, -1.14], [0.76, -1.14]] as const) frame.add('brass', bolt(0.055), at(x, y, -0.33, Math.PI / 2), false);
  root.add(frame.build(shop));
  const { m, main, side, low } = DRUMS;
  const spots: { teeth: number; way?: number; drum: number; kind: Finish }[] = [
    { teeth: main, drum: 0, kind: 'brass' },
    { teeth: side, way: 0.92, drum: 0.3, kind: 'bronze' },
    { teeth: side, way: Math.PI - 0.92, drum: 0.3, kind: 'bronze' },
    { teeth: low, way: -1.25, drum: 0.24, kind: 'bronze' },
  ];
  const c0 = V(0, -0.34, -0.1);
  const wheels = spots.map((s, i) => {
    const kit = new Kit(72 + i);
    addGear(kit, s.kind, { teeth: s.teeth, module: m, thick: 0.13, bore: 0.05, spokes: s.teeth > 20 ? 6 : 5, window: [0.78, 0.34] }, at(), 'brass');
    addAxle(kit, 0.05, 0.92, at(0, 0, 0.12));
    if (s.drum) {
      kit.add('oakPale', rod(s.drum * 0.9, 0.4, s.drum * 0.9, 32), at(0, 0, 0.32, Math.PI / 2));
      // Pierced cheeks, so the wound cable shows between the arms.
      const cheek = new THREE.Shape().absarc(0, 0, s.drum * 1.36, 0, Math.PI * 2, false);
      for (let j = 0; j < 5; j++) {
        const [a, b] = [(j / 5) * Math.PI * 2 + 0.2, ((j + 1) / 5) * Math.PI * 2 - 0.2];
        cheek.holes.push(new THREE.Path().absarc(0, 0, s.drum * 1.16, a, b, false).absarc(0, 0, s.drum * 0.5, b - 0.14, a + 0.14, true).closePath() as THREE.Path);
      }
      for (const z of [0.1, 0.54]) kit.add('brass', new THREE.ExtrudeGeometry(cheek, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 40 }), at(0, 0, z - 0.015), z > 0.3);
      kit.add('gold', ring(s.drum * 1.26, 0.018), at(0, 0, 0.57), false).add('ironDark', rod(s.drum * 0.86, 0.02, s.drum * 0.86, 32), at(0, 0, 0.51, Math.PI / 2), false);
      for (let j = 0; j < 4; j++) kit.add('cable', ring(s.drum * (0.62 + j * 0.13), 0.02, Math.PI * 2, 40), at(0, 0, 0.525), false);
      for (let j = 0; j < 8; j++) kit.add('cable', ring(s.drum * 0.93, 0.021, Math.PI * 2, 40), at(0, 0, 0.16 + j * 0.044, 0.02), false);
    } else {
      kit.add('bronze', ring(0.42, 0.035), at(0, 0, 0.09)).add('gold', turned([[0, 0.24], [0.1, 0.23], [0.16, 0.16], [0.2, 0.14], [0.2, 0.06], [0.05, 0.06]], 32), at(0, 0, 0, Math.PI / 2));
    }
    const g = kit.build(shop);
    const d = s.way === undefined ? 0 : pitchRadius(main, m) + pitchRadius(s.teeth, m);
    g.position.set(c0.x + Math.cos(s.way ?? 0) * d, c0.y + Math.sin(s.way ?? 0) * d, c0.z);
    root.add(g);
    return { g, ...s };
  });
  const turn = (a: number) => wheels.forEach(({ g, teeth, way }) => (g.rotation.z = way === undefined ? a : meshTurn(a, main, teeth, way)));
  turn(0);
  return { root, turn, right: wheels[1]!.g.position, left: wheels[2]!.g.position };
}

export function knightModel(shop: Workshop, skin: Workshop, stand = true) {
  const root = new THREE.Group();
  const body = new Kit(51);
  const rear = cuirass(false);
  body.add('steel', plate(rear, 60, 40, 0.035, [-1, 1], [0, 1]));
  trimmed(body, rear, 'bronze');
  // Neck plates and the flaring skirt.
  for (let i = 0; i < 4; i++) {
    const f: Surface = (u, v) => { const r = lerp(0.74 - i * 0.045, 0.68 - i * 0.045, v); return V(Math.sin(u * Math.PI) * r * 1.02, 1.36 + i * 0.15 + v * 0.2 + 0.05 * Math.cos(u * Math.PI) * (i - 2), Math.cos(u * Math.PI) * r * 0.94); };
    body.add('steel', plate(f, 60, 5, 0.026, [-1, 1], [0, 1])).add('bronze', bead((t) => f(lerp(-1, 1, t), 0), 0.02), at(), i % 2 === 0);
  }
  for (let i = 0; i < 4; i++) {
    const f: Surface = (u, v) => { const r = lerp(1.0 + i * 0.075, 1.12 + i * 0.075, v); return V(Math.sin(u * Math.PI) * r * 1.02, -1.55 - i * 0.24 - v * 0.31 + 0.07 * bump(Math.sin(u * Math.PI), 0.3) * (Math.cos(u * Math.PI) > 0 ? 1 : 0), Math.cos(u * Math.PI) * r * 0.84); };
    body.add('steel', plate(f, 72, 7, 0.03, [-1, 1], [0, 1])).add('bronze', bead((t) => f(lerp(-1, 1, t), 1), 0.026, 60), at(), i === 3);
    nails(body, (t) => { const p = f(lerp(-1, 1, t), 0.8); return p.multiply(V(1.03, 1, 1.03)); }, 26, 0.024);
  }
  body.add('leather', band(1.0, 0.19, 0.06, 0, Math.PI * 2), at(0, -1.58, 0, 0, 0, 0, [1.02, 1, 0.84]));
  body.add('brass', timber(0.3, 0.26, 0.05, 0.02), at(0, -1.58, 0.93)).add('ironDark', timber(0.18, 0.13, 0.06, 0.01), at(0, -1.58, 0.935));
  // The stand it is built on.
  if (stand) {
    body.add('oakDark', timber(0.34, 4.6, 0.34), at(0, -4.4, 0)).add('oakDark', timber(0.3, 3.4, 0.3), at(0, -6.4, 0, 0, 0, Math.PI / 2)).add('oakDark', timber(0.3, 3, 0.3), at(0, -6.45, 0, Math.PI / 2));
    for (const s of [-1, 1]) body.add('oakDark', timber(0.2, 1.6, 0.2), at(s * 0.62, -5.8, 0, 0, 0, s * 0.72));
  }
  body.add('iron', rod(0.11, 0.9), at(0, 1.7, 0)).add('iron', rod(0.08, 3.9), at(0, 1.08, 0, 0, 0, Math.PI / 2));
  root.add(body.build(shop));

  // The breastplate is made twice: in steel that burns away, and in glass that stays.
  const front = cuirass(true);
  const steel = new Kit(52);
  steel.add('steel', plate(front, 110, 44, 0.035, [-1, 1], [0, 1]));
  root.add(steel.build(skin));
  const ghost = new Kit(53);
  ghost.add('glass', plate(front, 80, 34, 0.02, [-1, 1], [0, 1]), at(), false);
  trimmed(ghost, front, 'bronze', 0.034);
  nails(ghost, (t) => front(lerp(-0.96, 0.96, t), 0.05).multiply(V(1.03, 1, 1.03)), 22, 0.03);
  root.add(ghost.build(shop));

  const works = windlass(shop);
  root.add(works.root);
  const { head, visor } = helmet(shop);
  head.position.set(0, 2.78, 0.05);
  root.add(head);
  const right = arm(shop, true, 80);
  right.shoulder.position.set(1.78, 0.98, 0);
  const left = arm(shop, false, 180);
  const flip = new THREE.Group();
  flip.scale.x = -1;
  left.shoulder.position.set(1.78, 0.98, 0);
  flip.add(left.shoulder);
  root.add(right.shoulder, flip);

  // Cables: from each drum over the shoulder, down the arm and round the elbow.
  const material = shop.material('cable');
  const ropes = Array.from({ length: 5 }, () => new Rope(material, 70, 0.021));
  ropes.forEach((r) => root.add(r.mesh));
  const inRoot = (g: THREE.Object3D, x: number, y: number, z: number) => root.worldToLocal(g.localToWorld(V(x, y, z)));
  /** pull runs from 0, at rest, to 1, arm raised. */
  const pose = (pull: number, look: number, lift: number, grip: number, sway = 0) => {
    works.turn(pull * 5.2);
    right.pose(lerp(0.2, 0.34, pull) + sway, lerp(0.22, 2.36, pull), lerp(-0.1, 0.22, pull) + sway * 2, grip);
    left.pose(0.17, 0.32, 0.05, 0.35);
    head.rotation.set(0, look, 0);
    visor.rotation.x = -lift;
    root.updateMatrixWorld(true);
    const z = 0.42;
    const out = lerp(0.2, 0.34, pull) + sway;
    const S = right.shoulder.position;
    // In the arm's own frame, wrapped onto each pulley, then carried into the body's.
    [0, 1].forEach((k) => {
      const d = works.right;
      const side = k ? 1 : -1;
      const start = V(d.x + 0.27 * Math.cos(1.9 - k * 2.6), d.y + 0.27 * Math.sin(1.9 - k * 2.6), 0.14 + k * 0.17);
      const over = wrap(V(S.x, S.y, z + 0.0), 0.21, k ? -1.9 + out * 0.4 : 1.9, k ? -0.35 + out : 0.1 + out, 8).map((p) => p);
      const bend = lerp(0.22, 2.36, pull);
      const round = wrap(V(0, -right.UP, 0.36), 0.225, side > 0 ? 0.05 : Math.PI - 0.05, side > 0 ? 0.05 : Math.PI + bend, 10).map((p) => inRoot(right.shoulder, p.x, p.y, p.z));
      const end = inRoot(right.elbow, k ? 0.15 : -0.17, k ? -0.42 : -right.LOW + 0.3, 0.2);
      ropes[k]!.follow([start, ...over, ...(k ? [round[0]!] : round), end], pull * 1.4);
    });
    // Down to the wrist, across to the other arm, and up to the visor.
    ropes[2]!.follow([...wrap(V(0, 0, 0.36), 0.22, Math.PI, Math.PI, 1).map((p) => inRoot(right.elbow, p.x + 0.3, p.y - 0.1, p.z - 0.08)), inRoot(right.wrist, 0.13, 0.02, 0.2), inRoot(right.wrist, 0.05, -0.3, 0.16)], pull);
    const l = works.left;
    ropes[3]!.follow([V(l.x - 0.2, l.y + 0.2, 0.3), ...wrap(V(-S.x, S.y, z), 0.21, 1.1, 3.0, 8), V(-S.x - 0.3, S.y - 1.1, 0.3)], pull);
    ropes[4]!.follow([V(l.x + 0.24, l.y + 0.14, 0.2), V(-0.1, 1.35, 0.12), V(-0.08, 2.2, 0.1)], pull);
  };
  pose(0, 0, 0, 0.3);
  return { root, pose };
}

export function buildKnight(): World & { anchor: THREE.Vector3 } {
  const stage = makeStage({ fov: 28, fog: 0.03, reach: 6, cool: 1.5 });
  const { scene, camera, lens, key, rim, lamp } = stage;
  addWorkshop(stage, { back: -8, floor: -6.6, roof: 16 });
  const [phase, skin] = [makePhase(), makePhase()];
  const knight = knightModel(new Workshop(phase), new Workshop(skin));
  scene.add(knight.root);
  scene.add(beam(phase, [-4.4, 8, -6], [2.4, -5, 2], 0.8, 2.4, 0.2).mesh);
  scene.add(dust(phase, { centre: [0, 0, 0], box: [12, 12, 13], size: 0.026, bright: 0.85 }).mesh);
  key.position.set(-5, 8, 8);
  key.intensity = 2.6;
  rim.position.set(6, 5, -6);
  rim.intensity = 1.9;
  lamp.position.set(3.6, -1.5, 4.5);
  lamp.intensity = 14;
  const heart = new THREE.PointLight('#FFB65C', 0, 5, 1.2);
  heart.position.set(0.15, 0.7, 1.2);
  scene.add(heart);
  const aim = V(0, 0);
  const anchor = V(0, 0, 0);
  return Object.assign(stage, {
    anchor,
    update(frame: number, frames: number) {
      const t = clamp(frame / Math.max(1, frames - 1));
      const time = frame / 30;
      for (const p of [phase, skin]) {
        p.uTime.value = time;
        p.uDraw.value = smooth(-0.06, 0.1, t);
        p.uInk.value = 1.1 * (1 - smooth(0.18, 0.23, t));
        p.uFront.value = t < 0.22 ? lerp(-3.2, 4.6, smooth(0.05, 0.21, t)) : 1e4;
      }
      // The steel over the chest burns away from the neck down.
      if (t > 0.27) skin.uFront.value = lerp(2.0, -2.1, smooth(0.27, 0.4, t));
      const pull = smooth(0.38, 0.66, t) - 0.34 * smooth(0.72, 0.82, t) + 0.34 * smooth(0.84, 0.95, t);
      phase.uHot.value = smooth(0.35, 0.4, t) * (0.35 + 0.65 * Math.max(smooth(0.36, 0.42, t) * (1 - smooth(0.6, 0.72, t)), smooth(0.7, 0.75, t) * (1 - smooth(0.92, 1, t))));
      const settle = 0.03 * Math.exp(-Math.max(0, t - 0.66) * 30) * Math.sin(time * 16) * (t > 0.66 ? 1 : 0);
      knight.pose(clamp(pull), 0.5 * smooth(0.5, 0.68, t) - 0.75 * smooth(0.74, 0.92, t), 0.95 * smooth(0.6, 0.74, t), lerp(0.9, 0.12, smooth(0.52, 0.7, t)) + 0.6 * smooth(0.8, 0.88, t), settle);
      heart.intensity = 2 * smooth(0.28, 0.42, t);
      const yaw = lerp(-0.5, 0.36, smooth(0, 1, t));
      const away = lerp(23, 20.5, smooth(0, 0.28, t)) - 3.6 * smooth(0.28, 0.44, t) + 3.3 * smooth(0.46, 0.68, t);
      aim.set(lerp(0.1, 1.05, smooth(0.36, 0.6, t)), lerp(0.5, 0.62, smooth(0.28, 0.42, t)) + 0.2 * smooth(0.5, 0.72, t), 0);
      camera.position.set(aim.x + Math.sin(yaw) * away, aim.y + lerp(-0.8, 1.6, t), Math.cos(yaw) * away);
      camera.lookAt(aim);
      lens.focus = away - 0.7;
      lens.exposure = 1.05;
      anchor.set(0.3, -0.1, 0.5);
    },
  });
}
