// Scene 6: the four machines hang together in one great circle. One by one they
// slow, stop, and rise away as golden dust.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../blood/noise.ts';
import type { World } from '../blood/world.ts';
import { ashes, beam, dust } from './air.ts';
import { clockwork } from './clockwork.ts';
import { scatter, Workshop } from './kit.ts';
import { knightModel } from './knight.ts';
import { makePhase } from './materials.ts';
import { chuteModel } from './parachute.ts';
import { glowLine } from './parchment.ts';
import { V } from './parts.ts';
import { screwModel } from './screw.ts';
import { makeStage } from './set.ts';
import { tankModel } from './tank.ts';

/** Turn reached by a wheel that runs at `rate`, then slows over `d` seconds and stops. */
export const windDown = (s: number, from: number, d: number, rate: number) => {
  const x = clamp((s - from) / d);
  return rate * (Math.min(s, from) + d * (x - x ** 3 + x ** 4 / 2));
};

export function buildConstellation(): World {
  const stage = makeStage({ fov: 32, fog: 0.008, reach: 7.5, cool: 0.8 });
  const { scene, camera, lens, key, rim, lamp } = stage;
  const air = makePhase();

  type Machine = { root: THREE.Object3D; size: number; lift: number; angle: number; move: (turn: number, time: number, alive: number) => void };
  const phases = [0, 1, 2, 3, 4].map(makePhase);
  const [a, b, c, d, e] = phases.map((p) => new Workshop(p)) as [Workshop, Workshop, Workshop, Workshop, Workshop];
  const screw = screwModel(a);
  screw.apart(0);
  const tank = tankModel(b);
  tank.open(0.34);
  // Only the glass breastplate is wanted here, so its steel twin is never shown.
  const hidden = makePhase();
  hidden.uFront.value = -1e3;
  const knight = knightModel(c, new Workshop(hidden), false);
  const chute = chuteModel(d);
  const heart = clockwork(
    e,
    [
      { root: [0, 0], teeth: 24, m: 0.05, z: 0, thick: 0.12, kind: 'brass', spokes: 6 },
      { from: 0, way: 0.9, teeth: 14, m: 0.05, z: 0, thick: 0.14, kind: 'bronze' },
      { from: 0, way: 2.9, teeth: 18, m: 0.05, z: 0, thick: 0.12, kind: 'gold', spokes: 5, trim: 'bronze' },
      { from: 0, way: -1.1, teeth: 16, m: 0.05, z: 0, thick: 0.14, kind: 'bronze', spokes: 5 },
    ],
    [-0.12, 0.12],
  );
  const machines: Machine[] = [
    { root: screw.root, size: 0.41, lift: -0.95, angle: 2.2, move: (turn) => screw.spin(turn * 1.5) },
    { root: tank.root, size: 0.36, lift: -0.65, angle: 3.96, move: (turn) => tank.drive(-turn) },
    { root: knight.root, size: 0.4, lift: -0.15, angle: -0.8, move: (turn, _t, alive) => knight.pose(0.5 + 0.5 * Math.sin(turn * 0.8) * lerp(0.4, 1, alive), 0.35 * Math.sin(turn * 0.5), 0.4 + 0.4 * Math.sin(turn * 0.6), 0.5 + 0.3 * Math.sin(turn)) },
    { root: chute.root, size: 0.37, lift: 0.1, angle: 0.9, move: (_turn, time, alive) => (chute.billow(time, 0.55 + 0.45 * alive), (chute.load.rotation.z = 0.06 * Math.sin(time * 1.2) * alive)) },
    { root: heart.root, size: 1, lift: 0, angle: 0, move: (turn) => heart.spin(turn) },
  ];
  machines.forEach((m) => m.move(0, 0, 1));
  const dying = machines.map((m, i) => {
    // Sampled before it is placed, so the dust starts exactly on its surfaces.
    const cloud = ashes(scatter(m.root, i === 4 ? 700 : 1500, 40 + i), 50 + i, 0.05);
    const holder = new THREE.Group();
    holder.add(m.root, cloud.mesh);
    holder.scale.setScalar(m.size);
    scene.add(holder);
    return { ...m, holder, cloud, phase: phases[i]! };
  });

  // The circle they hang on, with lines between them as on a star chart.
  const [RX, RY, CY] = [1.82, 2.75, 0.75];
  const oval = (k: number, from = 0) => Array.from({ length: 97 }, (_, i) => V(Math.cos(from + (i / 96) * Math.PI * 2) * RX * k, CY + Math.sin(from + (i / 96) * Math.PI * 2) * RY * k, -0.9));
  const chart = [glowLine(oval(1.0, 1), 0.012, 0.8), glowLine(oval(1.52, 3), 0.012, 0.45), glowLine(oval(1.56, 5), 0.006, 0.35), glowLine(oval(0.52, 2), 0.008, 0.6)];
  for (let i = 0; i < 24; i++) {
    const g = (i / 24) * Math.PI * 2;
    chart.push(glowLine([V(Math.cos(g) * RX * 1.52, CY + Math.sin(g) * RY * 1.52, -0.9), V(Math.cos(g) * RX * (i % 6 ? 1.47 : 1.3), CY + Math.sin(g) * RY * (i % 6 ? 1.47 : 1.3), -0.9)], 0.008, 0.6));
  }
  chart.forEach((l) => scene.add(l.mesh));
  scene.add(beam(air, [-6, 12, -8], [3, -8, 0], 1, 3.4, 0.16).mesh);
  const motes = dust(air, { count: 2800, centre: [0, 0.5, -1], box: [13, 17, 14], size: 0.034, bright: 0.9, drift: [0.03, 0.16, 0.02] });
  scene.add(motes.mesh);
  key.position.set(-5, 9, 9);
  rim.position.set(5, 5, -7);
  rim.intensity = 1.6;
  lamp.position.set(0.6, 0.4, 6);
  lamp.intensity = 3.5;
  lamp.distance = 12;
  const aim = V(0, 0);

  return Object.assign(stage, {
    update(frame: number, frames: number) {
      const t = clamp(frame / Math.max(1, frames - 1));
      const time = frame / 30;
      const seconds = frames / 30;
      air.uTime.value = time;
      dying.forEach((m, i) => {
        const p = m.phase;
        p.uTime.value = time;
        const stop = (0.2 + i * 0.065) * seconds;
        const slow = 0.1 * seconds;
        const alive = 1 - smooth(stop, stop + slow, time);
        m.move(2 + windDown(time, stop, slow, 1.5), 3 + windDown(time, stop, slow, 1), alive);
        // A breath of stillness, then the dust.
        const gone = clamp((time - stop - slow * 1.25) / (0.24 * seconds));
        p.uGone.value = gone * gone * (3 - 2 * gone);
        p.uDraw.value = 1;
        p.uInk.value = 0.5 * smooth(0.02, 0.3, gone) * (1 - smooth(0.45, 1, gone));
        m.cloud.uniforms.uGone.value = clamp((time - stop - slow * 1.25) / (0.42 * seconds));
        m.cloud.uniforms.uTime.value = time;
        m.root.visible = p.uGone.value < 1;
        const g = m.angle + 0.16 * (t - 0.3);
        if (i < 4) m.holder.position.set(Math.cos(g) * RX, CY + Math.sin(g) * RY + m.lift + 0.06 * Math.sin(time * 0.9 + i * 2) * alive, 0);
        else m.holder.position.set(0, CY, -0.3);
        m.holder.rotation.set(i < 4 ? 0.16 : 0, i < 4 ? [0.3, 0.5, -0.32, 0.55][i]! + 0.35 * (windDown(time, stop, slow, 1) / seconds) : 0, 0);
      });
      chart.forEach((l, i) => {
        l.draw.value = smooth(-0.1, 0.16 + (i % 7) * 0.02, t);
        l.bright.value = [0.8, 0.45, 0.35, 0.6][i] ?? 0.6;
        l.bright.value *= lerp(1, 0.22, smooth(0.6, 0.92, t));
      });
      const away = lerp(12.5, 21.5, 1 - (1 - smooth(0, 0.62, t)) ** 1.6) + 1.2 * smooth(0.6, 1, t);
      const yaw = lerp(-0.22, 0.12, smooth(0, 1, t));
      aim.set(0, lerp(1.2, 0.15, smooth(0, 0.35, t)), 0);
      camera.position.set(Math.sin(yaw) * away, aim.y + lerp(1.2, 0.5, t), Math.cos(yaw) * away);
      camera.lookAt(aim);
      lens.focus = away - 0.6;
      lens.blur = 0.3;
      lens.sun.set(-7, 13, -12);
      lens.shafts = 0.16;
    },
  });
}
