// Scene 2: the aerial screw of the 1480s. It rises part by part from its own
// drawing, spins up, and drives spirals of air down beneath it.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../blood/noise.ts';
import type { World } from '../blood/world.ts';
import { beam, dust, vortex } from './air.ts';
import { gear, meshTurn, pitchRadius } from './gears.ts';
import { at, between, Kit, Workshop } from './kit.ts';
import { makePhase, type Finish } from './materials.ts';
import { sheet } from './parchment.ts';
import { addAxle, addGear, band, bolt, ring, rivet, rod, sagging, timber, turned, V } from './parts.ts';
import { makeStage } from './set.ts';

const TURNS = 1.62;
const LOW = 1.35;
const RISE = 3.0;
/** The sail's outer edge: wide below, narrowing as it climbs. */
const edgeRadius = (u: number) => lerp(2.75, 1.5, u ** 1.15) * smooth(-0.05, 0.05, u);
const spiral = (u: number, r: number) => {
  const a = u * TURNS * Math.PI * 2;
  return V(Math.cos(a) * r, LOW + u * RISE, -Math.sin(a) * r);
};
const RIBS = 26;

/** The linen, pulled tight over the ribs and hollowed between them by the air. */
function sail() {
  const [U, S] = [RIBS * 10, 16];
  const pos: number[] = [];
  const along: number[] = [];
  const alongN: number[] = [];
  const index: number[] = [];
  let run = 0;
  for (let i = 0; i <= U; i++) {
    const u = i / U;
    const between01 = (i % 10) / 10;
    const hollow = Math.sin(between01 * Math.PI) ** 0.8;
    run += ((TURNS * Math.PI * 2) / U) * 1.8;
    for (let j = 0; j <= S; j++) {
      const s = j / S;
      const r = lerp(0.13, edgeRadius(u) * (1 - 0.018 * hollow), s);
      const p = spiral(u, r);
      // Leans up a little towards the rim, with fine creases running out from the mast.
      p.y += 0.16 * s - 0.13 * hollow * Math.sin(Math.PI * Math.min(1, s * 1.08)) + 0.012 * Math.sin(u * 900 + s * 5) * (1 - s);
      pos.push(p.x, p.y, p.z);
      along.push(run, r, 0);
      alongN.push(0, 0, 1);
      if (i < U && j < S) {
        const k = i * (S + 1) + j;
        index.push(k, k + 1, k + S + 1, k + 1, k + S + 2, k + S + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 3));
  g.setAttribute('alongN', new THREE.Float32BufferAttribute(alongN, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const DRIVE = { ring: 48, pinion: 13, m: 0.085 };
export function screwModel(shop: Workshop) {
  const root = new THREE.Group();
  // The base: two round decks of boards, held apart by turned posts.
  const base = new Kit(21);
  const disc = (r: number, y: number, boards: number, kind: Finish) => {
    for (let i = 0; i < boards; i++) {
      const x = -r + ((i + 0.5) / boards) * 2 * r;
      const w = (2 * r) / boards;
      const long = 2 * Math.sqrt(Math.max(0.05, r * r - Math.max(Math.abs(x) - w * 0.3, 0) ** 2)) - 0.06;
      base.add(kind, timber(w - 0.018, long, 0.09, 0.012), at(x, y, 0, Math.PI / 2));
      for (const s of [-1, 1]) base.add('iron', rivet(0.02), at(x, y + 0.045, s * (long / 2 - 0.12)), false);
    }
    base.add('oakDark', band(r - 0.05, 0.17, 0.09, 0, Math.PI * 2), at(0, y, 0)).add('bronze', band(r + 0.035, 0.05, 0.02, 0, Math.PI * 2), at(0, y + 0.05, 0)).add('bronze', band(r + 0.035, 0.05, 0.02, 0, Math.PI * 2), at(0, y - 0.05, 0));
    for (let i = 0; i < 36; i++) base.add('brass', rivet(0.022), at(0, 0, 0, 0, (i / 36) * Math.PI * 2).multiply(at(r + 0.045, y, 0, 0, 0, -Math.PI / 2)), false);
  };
  disc(2.55, 0.0, 15, 'oak');
  const post = turned([[0.07, 0], [0.11, 0.02], [0.11, 0.07], [0.06, 0.12], [0.085, 0.28], [0.06, 0.46], [0.11, 0.52], [0.11, 0.58], [0.07, 0.6]], 24);
  for (let i = 0; i < 10; i++) base.add('oakPale', post, at(0, 0, 0, 0, ((i + 0.5) / 10) * Math.PI * 2).multiply(at(2.38, 0.05, 0)));
  base.add('oakDark', band(2.26, 0.09, 0.26, 0, Math.PI * 2), at(0, 0.69, 0));
  base.add('bronze', band(2.52, 0.09, 0.025, 0, Math.PI * 2), at(0, 0.69, 0));
  for (let i = 0; i < 10; i++) base.add('brass', bolt(0.035), at(0, 0, 0, 0, ((i + 0.5) / 10) * Math.PI * 2).multiply(at(2.4, 0.735, 0)), false);
  base.add('iron', turned([[0.0, 0.04], [0.42, 0.04], [0.42, 0.09], [0.24, 0.13], [0.2, 0.24], [0.16, 0.26], [0, 0.26]], 36));
  root.add(base.build(shop));

  // The turnstile: a great toothed ring on the mast, driven by four pinions with crank handles.
  const turn = new Kit(22);
  const flat = at(0, 0.42, 0, -Math.PI / 2);
  turn.add('oak', gear({ teeth: DRIVE.ring, module: DRIVE.m, thick: 0.17, bore: 0.13, spokes: 8, window: [0.84, 0.2] }), flat);
  turn.add('bronze', ring(pitchRadius(DRIVE.ring, DRIVE.m) * 0.9, 0.025), flat.clone().multiply(at(0, 0, 0.09)));
  for (let i = 0; i < 24; i++) turn.add('brass', bolt(0.028), at(0, 0, 0, 0, (i / 24) * Math.PI * 2).multiply(at(1.79, 0.505, 0)), false);
  turn.add('oakDark', turned([[0, 0.26], [0.1, 0.26], [0.13, 0.34], [0.22, 0.36], [0.22, 0.54], [0.15, 0.62], [0.13, 0.9], [0.17, 0.96], [0.17, 1.06], [0.115, 1.14], [0.1, 2.6], [0.085, 4.55], [0.12, 4.62], [0.13, 4.74], [0.07, 4.86], [0.1, 4.95], [0.085, 5.06], [0.03, 5.16], [0, 5.18]], 32));
  for (const y of [0.98, 1.22, 2.2, 3.2, 4.2, 4.5]) turn.add('bronze', band(0.1, 0.07, 0.03, 0, Math.PI * 2), at(0, y, 0));
  const hub = new THREE.Group();
  hub.add(turn.build(shop));

  // Capstan bars for the crew.
  const bars = new Kit(23);
  for (let i = 0; i < 4; i++) bars.add('oakPale', rod(0.045, 1.55, 0.03), at(0, 0, 0, 0, (i * Math.PI) / 2).multiply(at(0.85, 1.01, 0, 0, 0, -Math.PI / 2))).add('bronze', band(0.045, 0.06, 0.012, 0, Math.PI * 2), at(0, 0, 0, 0, (i * Math.PI) / 2).multiply(at(1.5, 1.01, 0, 0, 0, -Math.PI / 2)));
  hub.add(bars.build(shop));

  // Ribs, rim and stays.
  const frame = new Kit(24);
  const rim = new THREE.CatmullRomCurve3(Array.from({ length: 120 }, (_, i) => spiral(i / 119, edgeRadius(i / 119) + 0.01).add(V(0, 0.16))));
  frame.add('iron', new THREE.TubeGeometry(rim, 420, 0.034, 9));
  const lip = new THREE.CatmullRomCurve3(Array.from({ length: 120 }, (_, i) => spiral(i / 119, edgeRadius(i / 119) - 0.05).add(V(0, 0.18))));
  frame.add('rope', new THREE.TubeGeometry(lip, 420, 0.018, 6), at(), false);
  for (let i = 0; i <= RIBS; i++) {
    const u = i / RIBS;
    const out = spiral(u, edgeRadius(u)).add(V(0, 0.16));
    if (edgeRadius(u) < 0.4) continue;
    frame.add('iron', rod(0.022, 1, 0.014, 10), between(spiral(u, 0.08), out));
    frame.add('bronze', rivet(0.055), at(out.x, out.y + 0.01, out.z), false);
    frame.add('bronze', band(0.1, 0.05, 0.022, 0, Math.PI * 2), at(0, spiral(u, 0).y, 0), false);
    // Lacing that holds the cloth to its rib.
    for (let k = 1; k < 8; k++) {
      const p = spiral(u, lerp(0.2, edgeRadius(u), k / 8));
      frame.add('rope', ring(0.032, 0.008, Math.PI * 2, 10), at(p.x, p.y + (0.16 * k) / 8, p.z, 0, u * TURNS * Math.PI * 2 + Math.PI / 2), false);
    }
  }
  for (let i = 0; i < 9; i++) {
    const u = 0.06 + i * 0.075;
    const a = spiral(u, edgeRadius(u)).add(V(0, 0.18));
    frame.add('rope', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sagging(V(0, 4.72), a, 0.05)), 20, 0.011, 5), at(), i % 2 === 0);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    frame.add('rope', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sagging(V(0, 2.5), V(Math.cos(a) * 1.78, 0.5, Math.sin(a) * 1.78), 0.03)), 16, 0.012, 5), at(), false);
  }
  const rotor = new THREE.Group();
  rotor.add(frame.build(shop));
  const cloth = new THREE.Group();
  const linen = new Kit(25);
  linen.add('linen', sail(), at(), false);
  for (let i = 0; i <= RIBS; i += 1) linen.ink([spiral(i / RIBS, 0.13), spiral(i / RIBS, edgeRadius(i / RIBS))]);
  cloth.add(linen.build(shop));
  hub.add(rotor, cloth);
  root.add(hub);

  const orbit = pitchRadius(DRIVE.ring, DRIVE.m) + pitchRadius(DRIVE.pinion, DRIVE.m);
  const pinions = [0.4, 0.4 + Math.PI / 2, 0.4 + Math.PI, 0.4 + 1.5 * Math.PI].map((way, i) => {
    const kit = new Kit(30 + i);
    // Built about z, then laid flat with its axle upright.
    const up = at(0, 0, 0, -Math.PI / 2);
    addGear(kit, 'bronze', { teeth: DRIVE.pinion, module: DRIVE.m, thick: 0.22, bore: 0.05, spokes: 0 }, up, 'brass');
    addAxle(kit, 0.05, 1.05, up.clone().multiply(at(0, 0, 0.14)));
    kit.add('iron', timber(0.05, 0.42, 0.05, 0.01), at(0.17, 0.62, 0, 0, 0, Math.PI / 2)).add('oakPale', turned([[0, 0], [0.035, 0], [0.045, 0.1], [0.05, 0.18], [0.035, 0.3], [0, 0.31]], 16), at(0.35, 0.62, 0));
    const g = kit.build(shop);
    g.position.set(Math.cos(way) * orbit, 0.42, -Math.sin(way) * orbit);
    root.add(g);
    return { g, way };
  });
  const spin = (a: number) => {
    hub.rotation.y = a;
    pinions.forEach(({ g, way }) => (g.rotation.y = meshTurn(a, DRIVE.ring, DRIVE.pinion, way)));
  };
  /** 1 is exploded: rotor and cloth hang above the base. */
  const apart = (k: number) => {
    rotor.position.y = 1.5 * k;
    cloth.position.y = 3.1 * k * k + 1.5 * k;
    pinions.forEach(({ g, way }) => g.position.set(Math.cos(way) * (orbit + 1.6 * k), 0.42 + 0.7 * k, -Math.sin(way) * (orbit + 1.6 * k)));
  };
  spin(0);
  return { root, spin, apart };
}

/** Turn reached after s seconds of spinning up to a full rate. */
export const spinUp = (s: number, rate: number, time: number) => (s <= 0 ? 0 : rate * (s - time * (1 - Math.exp(-s / time))));

export function buildScrew(): World & { anchor: THREE.Vector3 } {
  const stage = makeStage({ fov: 32, fog: 0.018, reach: 7, cool: 1.15 });
  const { scene, camera, lens, key, rim, lamp } = stage;
  const phase = makePhase();
  const screw = screwModel(new Workshop(phase));
  scene.add(screw.root);
  // The page it was drawn on, lying far below, with others drifting behind.
  const floor = sheet(phase, 'screw', 0, { size: 17, curl: 0.05, paper: 0.2, ink: 0.55 });
  floor.mesh.rotation.x = -Math.PI / 2;
  floor.mesh.position.set(0, -2.6, -2.2);
  scene.add(floor.mesh);
  const pages = ([['gears', 1, [-4.6, 5.4, -7], 0.5], ['man', 3, [4.9, 2.2, -7.5], -0.45], ['screw', 2, [3.4, 8.2, -9], -0.3], ['chute', 1, [-4.4, 0.2, -6.5], 0.4]] as const).map(([page, seed, p, yaw]) => {
    const s = sheet(phase, page, seed, { size: 4.6, curl: 0.3, paper: 0.12, ink: 0.4 });
    s.mesh.position.set(p[0], p[1], p[2]);
    s.mesh.rotation.y = yaw;
    scene.add(s.mesh);
    return s;
  });
  const air = vortex(phase, 11, (i, u) => {
    const a = (i / 11) * Math.PI * 2 - u * (4.6 + (i % 3) * 0.7);
    const wide = lerp(1.05 + (i % 4) * 0.4, 2.7 + (i % 3) * 0.75, u ** 1.3);
    return V(Math.cos(a) * wide, lerp(2.1 - (i % 3) * 0.3, -4.4, u), Math.sin(a) * wide);
  });
  scene.add(air.group);
  scene.add(beam(phase, [-4.6, 11, -5], [2.2, -2.6, 1.4], 0.8, 2.6, 0.24).mesh, beam(phase, [-2, 12, -6], [4.4, -2.6, -1], 0.5, 1.9, 0.18).mesh);
  const motes = dust(phase, { centre: [0, 2, 0], box: [14, 13, 14], size: 0.034, bright: 1, drift: [0.04, -0.02, 0.03] });
  scene.add(motes.mesh);
  key.position.set(-6, 10, 6);
  key.target.position.set(0, 2, 0);
  rim.position.set(5, 3, -7);
  rim.intensity = 1.5;
  lamp.position.set(2.8, -1.6, 3.4);
  lamp.intensity = 26;
  const aim = V(0, 0);
  const anchor = V(0, 0, 0);
  return Object.assign(stage, {
    anchor,
    update(frame: number, frames: number) {
      const t = clamp(frame / Math.max(1, frames - 1));
      const time = frame / 30;
      const seconds = frames / 30;
      phase.uTime.value = time;
      phase.uDraw.value = smooth(-0.05, 0.12, t);
      phase.uInk.value = 1.1 * (1 - smooth(0.24, 0.31, t));
      phase.uFront.value = t < 0.3 ? lerp(-0.7, 10.5, smooth(0.07, 0.29, t)) : 1e4;
      floor.bright.value = 0.55 - 0.25 * smooth(0.3, 0.5, t);
      floor.draw.value = smooth(-0.1, 0.16, t);
      screw.apart(1 - smooth(0.12, 0.36, t));
      const s = time - 0.34 * seconds;
      const a = 0.35 + 0.12 * time + spinUp(s, 5.4, 1.5);
      screw.spin(a);
      const power = smooth(0.4, 0.62, t);
      air.uniforms.uPower.value = 0.62 * power;
      air.uniforms.uFlow.value = spinUp(s, 0.95, 1.4);
      // It lifts a little, straining against its weight.
      const lift = 0.5 * smooth(0.5, 0.95, t) + 0.025 * Math.sin(time * 5) * power;
      screw.root.position.y = lift;
      screw.root.rotation.z = 0.02 * Math.sin(time * 1.7) * power;
      motes.uniforms.uDrift.value.set(0.04, -0.02, 0.03);
      pages.forEach((p, i) => (p.draw.value = smooth(0.03 * i, 0.3 + 0.05 * i, t)));
      const yaw = lerp(-0.5, 0.45, t);
      const high = lerp(0.42, 0.13, smooth(0, 0.85, t));
      const away = lerp(15.5, 18.6, smooth(0.0, 0.3, t)) - 1.9 * smooth(0.45, 1, t);
      aim.set(0, lerp(0.9, 1.25, smooth(0.1, 0.5, t)), 0);
      camera.position.set(Math.sin(yaw) * Math.cos(high) * away, aim.y + Math.sin(high) * away, Math.cos(yaw) * Math.cos(high) * away);
      camera.lookAt(aim);
      lens.focus = away - 1.4;
      lens.sun.set(-5, 12, -8);
      anchor.set(0.95, 3.35 + lift, 0.5);
    },
  });
}
