// Scene 5: the pyramid parachute of about 1485, sinking through sunlit dust
// among pages of anatomy and mirrored writing.
import * as THREE from 'three';
import { clamp, lerp, noise3, smooth } from '../blood/noise.ts';
import type { World } from '../blood/world.ts';
import { beam, dust } from './air.ts';
import { at, between, Kit, Workshop } from './kit.ts';
import { makePhase } from './materials.ts';
import { sheet, type Page } from './parchment.ts';
import { band, bolt, ring, rod, timber, turned, V } from './parts.ts';
import { makeStage } from './set.ts';

const HALF = 1.9;
const TALL = 3.5;
const [NU, NV, GORES] = [40, 26, 5];

/** A point of one linen side: u across the hem, v from hem to peak. */
function clothPoint(side: number, u: number, v: number, time: number, air: number, out: THREE.Vector3) {
  const x = (u * 2 - 1) * HALF * (1 - v);
  const fill = Math.sin(Math.PI * clamp(u)) ** 0.7 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) ** 0.8;
  // Sewn from strips, so each strip swells between its seams.
  const strip = Math.abs(Math.sin(Math.PI * u * GORES)) ** 0.7;
  const flutter = 0.05 * noise3(u * 4 + side * 9, v * 3.4 - time * 1.9, time * 0.9) + 0.02 * Math.sin(v * 14 - time * 6 + u * 9) * (1 - v);
  const swell = fill * (0.3 * air + flutter * 1.6) + 0.03 * strip * (1 - v) * air;
  const depth = HALF * (1 - v) + swell;
  const y = v * TALL + swell * 0.45;
  const a = (side * Math.PI) / 2;
  return out.set(Math.cos(a) * x + Math.sin(a) * depth, y, -Math.sin(a) * x + Math.cos(a) * depth);
}

export function chuteModel(shop: Workshop) {
  const root = new THREE.Group();
  const cloths = [0, 1, 2, 3].map((side) => {
    const pos: number[] = [];
    const along: number[] = [];
    const alongN: number[] = [];
    const index: number[] = [];
    const p = new THREE.Vector3();
    for (let i = 0; i <= NU; i++)
      for (let j = 0; j <= NV; j++) {
        const [u, v] = [i / NU, (j / NV) * 0.985];
        pos.push(...clothPoint(side, u, v, 0, 1, p).toArray());
        along.push((u * 2 - 1) * HALF * (1 - v * 0.5), v * TALL, 0);
        alongN.push(0, 0, 1);
        if (i < NU && j < NV) {
          const k = i * (NV + 1) + j;
          index.push(k, k + NV + 1, k + 1, k + 1, k + NV + 1, k + NV + 2);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('along', new THREE.Float32BufferAttribute(along, 3));
    g.setAttribute('alongN', new THREE.Float32BufferAttribute(alongN, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const kit = new Kit(300 + side);
    kit.add('linen', g, at(), false);
    // Seams, drawn with the plan.
    for (let k = 0; k <= GORES; k++) kit.ink([0, 0.25, 0.5, 0.75, 0.98].map((v) => clothPoint(side, k / GORES, v, 0, 1, new THREE.Vector3())));
    const group = kit.build(shop);
    root.add(group);
    return { mesh: group.children[0] as THREE.Mesh, side };
  });
  // Stitched seams follow the cloth.
  const seamMaterial = shop.material('leather');
  const seams = [0, 1, 2, 3].flatMap((side) => Array.from({ length: GORES - 1 }, (_, k) => ({ side, u: (k + 1) / GORES })));

  const frame = new Kit(310);
  const beamLong = HALF * 2 + 0.62;
  for (let i = 0; i < 4; i++) {
    const turn = at(0, 0, 0, 0, (i * Math.PI) / 2);
    const put = (kind: Parameters<Kit['add']>[0], g: THREE.BufferGeometry, m: THREE.Matrix4, draw = true) => frame.add(kind, g, turn.clone().multiply(m), draw);
    put('oak', timber(0.15, beamLong, 0.15, 0.022), at(0, i % 2 ? 0.0 : -0.02, HALF, 0, 0, Math.PI / 2));
    put('oakPale', rod(0.05, 2.62, 0.05), at(HALF - 0.93, -0.03, HALF - 0.93, 0, 0, Math.PI / 2).multiply(at(0, 0, 0, -Math.PI / 4)), true);
    // Lashings where the timbers cross.
    for (let k = -4; k <= 4; k++) put('rope', ring(0.125, 0.017, Math.PI * 2, 14), at(HALF - 0.17 + k * 0.032, 0, HALF, 0, Math.PI / 2), false), put('rope', ring(0.125, 0.017, Math.PI * 2, 14), at(HALF, 0, HALF - 0.17 + k * 0.032), false);
    put('bronze', timber(0.34, 0.34, 0.03, 0.01), at(HALF, 0.1, HALF, Math.PI / 2));
    for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]] as const) put('brass', bolt(0.026), at(HALF + a * 0.11, 0.115, HALF + b * 0.11), false);
    // The hem is laced to its timber.
    for (let k = 0; k < 17; k++) put('rope', ring(0.112, 0.012, Math.PI * 2, 12), at(-HALF + 0.35 + (k * (2 * HALF - 0.7)) / 16, 0.0, HALF, 0, Math.PI / 2), false);
    // Corner poles up to the peak.
    put('oakPale', rod(0.047, 1, 0.03), between(V(HALF - 0.03, 0.06, HALF - 0.03), V(0.03, TALL + 0.02, 0.03)));
    for (const k of [0.28, 0.56, 0.8]) for (let j = -2; j <= 2; j++) { const u = k + j * 0.008; put('rope', ring(0.062, 0.011, Math.PI * 2, 10), at((HALF - 0.03) * (1 - u), u * TALL, (HALF - 0.03) * (1 - u), Math.PI / 2 - 0.5, 0, 0.5), false); }
  }
  frame.add('bronze', turned([[0, -0.2], [0.13, -0.16], [0.17, -0.02], [0.13, 0.05], [0.07, 0.09], [0.1, 0.17], [0.085, 0.24], [0.02, 0.31], [0, 0.31]], 32), at(0, TALL + 0.05, 0));
  root.add(frame.build(shop));

  // Ropes gather at an oak hoop, which carries a slung barrel of ballast.
  const load = new THREE.Group();
  const HANG = -2.9;
  const hang = new Kit(311);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const a = Math.atan2(z, x);
    hang.add('rope', rod(0.022, 1, 0.022, 8), between(V(x * HALF, -0.06, z * HALF), V(Math.cos(a) * 0.4, HANG, Math.sin(a) * 0.4)));
    for (let k = 0; k < 3; k++) hang.add('rope', ring(0.055, 0.016, Math.PI * 2, 10), at(Math.cos(a) * 0.41, HANG + 0.03 + k * 0.03, Math.sin(a) * 0.41, Math.PI / 2), false);
    hang.add('rope', rod(0.018, 1, 0.018, 8), between(V(Math.cos(a) * 0.4, HANG, Math.sin(a) * 0.4), V(Math.cos(a) * 0.33, HANG - 0.62, Math.sin(a) * 0.33)), false);
  }
  hang.add('oak', ring(0.42, 0.05), at(0, HANG, 0, Math.PI / 2));
  const barrelAt = HANG - 1.02;
  hang.add('oak', turned([[0, -0.45], [0.31, -0.45], [0.31, -0.5], [0.355, -0.5], [0.41, -0.22], [0.43, 0], [0.41, 0.22], [0.355, 0.5], [0.31, 0.5], [0.31, 0.45], [0, 0.45]], 28), at(0, barrelAt, 0));
  for (const [y, r] of [[-0.42, 0.372], [-0.24, 0.408], [0.24, 0.408], [0.42, 0.372]] as const) hang.add('iron', band(r, 0.07, 0.02, 0, Math.PI * 2), at(0, barrelAt + y, 0));
  hang.add('leather', band(0.43, 0.09, 0.025, 0, Math.PI * 2), at(0, barrelAt, 0)).add('brass', ring(0.07, 0.014), at(0, barrelAt, 0.48));
  load.add(hang.build(shop));
  root.add(load);

  const seamTubes = seams.map(({ side, u }) => {
    const g = new THREE.BufferGeometry();
    const n = 19;
    for (const name of ['position', 'normal', 'aT', 'aTn']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < n - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2, i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    g.setIndex(index);
    const mesh = new THREE.Mesh(g, seamMaterial);
    mesh.frustumCulled = false;
    root.add(mesh);
    return { g, side, u, n };
  });
  const p = new THREE.Vector3();
  /** air is how full the cloth is, 0 to 1. */
  const billow = (time: number, air: number) => {
    for (const { mesh, side } of cloths) {
      const a = mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) a.setXYZ(i * (NV + 1) + j, ...(clothPoint(side, i / NU, (j / NV) * 0.985, time, air, p).toArray() as [number, number, number]));
      a.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    for (const { g, side, u, n } of seamTubes) {
      const [a, b, t, tn] = ['position', 'normal', 'aT', 'aTn'].map((k) => g.attributes[k] as THREE.BufferAttribute) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
      const o = V(Math.sin((side * Math.PI) / 2), 0.5, Math.cos((side * Math.PI) / 2)).normalize();
      for (let i = 0; i < n; i++)
        for (const s of [0, 1]) {
          const v = (i / (n - 1)) * 0.95;
          clothPoint(side, u + ((s - 0.5) * 0.011) / Math.max(0.12, 1 - v), v, time, air, p).addScaledVector(o, 0.012);
          a.setXYZ(i * 2 + s, p.x, p.y, p.z), b.setXYZ(i * 2 + s, o.x, o.y, o.z), t.setXYZ(i * 2 + s, s * 0.05, v * 3, 0), tn.setXYZ(i * 2 + s, 0, 0, 1);
        }
      for (const x of [a, b, t, tn]) x.needsUpdate = true;
    }
  };
  billow(0, 1);
  return { root, load, billow };
}

export function buildParachute(): World & { anchor: THREE.Vector3 } {
  const stage = makeStage({ fov: 32, fog: 0.014, reach: 6.5, cool: 0.7 });
  const { scene, camera, lens, key, rim, lamp } = stage;
  const phase = makePhase();
  const chute = chuteModel(new Workshop(phase));
  scene.add(chute.root);
  const pages = ([
    ['ribs', 3, 0, 4.7, 1.4, 3.1], ['arm', 0, 1.05, 4.9, -1.4, 3.0], ['man', 3, 2.1, 5.0, 3.5, 3.3], ['chute', 1, 3.14, 4.8, 0.2, 3.1], ['knight', 2, 4.2, 5.1, -2.7, 3.0], ['screw', 0, 5.25, 4.9, 2.9, 3.0], ['gears', 2, 0.55, 7.6, 5.4, 3.6], ['man', 1, 2.7, 8.2, -3.6, 3.8], ['tank', 2, 4.7, 7.8, 5.2, 3.7], ['arm', 3, 0.2, 5.6, -5.6, 3.3], ['chute', 0, 1.9, 6.4, -6.4, 3.4], ['ribs', 1, 3.6, 5.8, -5.2, 3.2], ['gears', 3, 5.0, 6.2, -6.8, 3.4],
  ] as [Page, number, number, number, number, number][]).map(([page, seed, angle, far, y, size]) => {
    const s = sheet(phase, page, seed, { size, curl: 0.3, paper: 0.26, ink: 0.85 });
    scene.add(s.mesh);
    return { ...s, angle, far, y };
  });
  // Sun from high on the left, in wide shafts.
  const shafts = ([[-7, 11, -7, 3.4, -7, 1, 0.9, 3.0, 0.34], [-4.4, 12, -8, 5.4, -7, -1, 0.7, 2.4, 0.3], [-8.4, 9, -4, 0.6, -8, 3, 0.6, 2.0, 0.22], [-1.5, 12.5, -9, 7.4, -6, -4, 0.8, 2.6, 0.2]] as const).map(([a, b, c, d, e, f, w1, w2, k]) => beam(phase, [a, b, c], [d, e, f], w1, w2, k, '#FFC57A'));
  shafts.forEach((s) => scene.add(s.mesh));
  const motes = dust(phase, { count: 3200, centre: [0, 0, 0], box: [15, 15, 15], size: 0.036, bright: 1.15, drift: [0.05, 0.42, 0.03] });
  scene.add(motes.mesh);
  key.position.set(-7, 10, 3.5);
  key.intensity = 3.7;
  rim.position.set(-3, 6, -8);
  rim.color.set('#FFD8A0');
  rim.intensity = 2.4;
  lamp.position.set(3.4, -2.4, 4.6);
  lamp.intensity = 20;
  const aim = V(0, 0);
  const anchor = V(0, 0, 0);
  return Object.assign(stage, {
    anchor,
    update(frame: number, frames: number) {
      const t = clamp(frame / Math.max(1, frames - 1));
      const time = frame / 30;
      phase.uTime.value = time;
      phase.uAxis.value.set(0, 1, 0);
      phase.uDraw.value = smooth(-0.06, 0.09, t);
      phase.uInk.value = 1.1 * (1 - smooth(0.18, 0.24, t));
      const drop = lerp(1.5, -0.55, smooth(-0.3, 1.1, t));
      phase.uFront.value = t < 0.23 ? drop + lerp(-5.2, 5, smooth(0.04, 0.22, t)) : 1e4;
      const sway = 0.09 * Math.sin(time * 1.15);
      chute.root.position.set(0.28 * Math.sin(time * 0.6), drop, 0);
      chute.root.rotation.set(0.05 * Math.sin(time * 0.95 + 1), 0.45 + time * 0.13, sway * 0.75);
      chute.load.rotation.set(0.05 * Math.sin(time * 1.3), 0, -sway * 0.55);
      chute.billow(time, 0.82 + 0.18 * Math.sin(time * 1.6));
      pages.forEach(({ mesh, draw, fade, angle, far, y }, i) => {
        const a = angle + time * 0.17;
        // They rise past as the parachute sinks.
        mesh.position.set(Math.sin(a) * far * 0.82, y + (t - 0.5) * 2.2 + 0.12 * Math.sin(time * 0.6 + i), Math.cos(a) * far - 1.4);
        mesh.rotation.set(0.06 * Math.sin(time * 0.5 + i), -0.55 * Math.sin(a), 0.07 * Math.sin(i * 1.9 + time * 0.3));
        draw.value = smooth(-0.22 + 0.04 * i, 0.12 + 0.035 * i, t);
        // Pages passing in front of the parachute thin out.
        fade.value = 1 - 0.8 * smooth(0.6, 3.2, mesh.position.z) * (1 - 0.6 * smooth(1.6, 3.6, Math.abs(mesh.position.x)));
      });
      const yaw = lerp(-0.28, 0.24, t);
      const away = lerp(24.5, 21, smooth(0, 1, t));
      aim.set(0, lerp(-0.1, -0.45, t), 0);
      camera.position.set(Math.sin(yaw) * away, aim.y + lerp(-1.6, 2.4, smooth(0, 1, t)), Math.cos(yaw) * away);
      camera.lookAt(aim);
      lens.focus = away - 1;
      lens.blur = 0.32;
      lens.sun.set(-9, 13, -14);
      lens.shafts = 0.3;
      anchor.set(0, TALL * 0.62, HALF * 0.5).applyEuler(chute.root.rotation).add(chute.root.position);
    },
  });
}
