// Scene 1: pages of a notebook hang in the dark. The camera flies between them
// into a drawing of circle and square, which turns into brass clockwork.
import { clamp, lerp, smooth } from '../blood/noise.ts';
import type { World } from '../blood/world.ts';
import { beam, dust } from './air.ts';
import { grandClockwork } from './clockwork.ts';
import { Workshop } from './kit.ts';
import { makePhase } from './materials.ts';
import { glowLine, sheet, type Page } from './parchment.ts';
import { V } from './parts.ts';
import { makeStage } from './set.ts';

const arc = (x: number, y: number, z: number, r: number, from = 0, to = Math.PI * 2) => Array.from({ length: 65 }, (_, i) => V(x + Math.cos(from + ((to - from) * i) / 64) * r, y + Math.sin(from + ((to - from) * i) / 64) * r, z));

export function buildCodex(): World {
  const stage = makeStage({ fov: 34, fog: 0.022, reach: 5.5, cool: 0.35 });
  const { scene, camera, lens, key, rim, lamp } = stage;
  const phase = makePhase();
  phase.uAxis.value.set(0.34, 0.94, 0).normalize();
  const works = grandClockwork(new Workshop(phase));
  scene.add(works.root);

  // Pages, from the nearest to the farthest. `at` is when each one is written.
  const pages = ([
    ['man', 3, [-0.35, 0.55, 13.2], 0.2, 3.7, 0], ['gears', 1, [2.15, 1.7, 10.6], -0.5, 3.2, 0.05], ['arm', 2, [-2.35, -0.9, 9.4], 0.55, 3.2, 0.09], ['screw', 0, [-2.5, 3.0, 7.2], 0.5, 3.1, 0.12],
    ['tank', 2, [2.75, -1.6, 6.4], -0.6, 3.3, 0.15], ['ribs', 3, [3.3, 3.6, 3.2], -0.5, 3.4, 0.18], ['chute', 1, [-3.7, -2.7, 2.6], 0.55, 3.2, 0.2], ['knight', 2, [-3.9, 4.6, -1], 0.4, 3.6, 0.2], ['gears', 0, [4.0, -4.2, -1.5], -0.35, 3.8, 0.2], ['man', 1, [0.2, 6.4, -4.5], 0.05, 4.6, 0.2],
  ] as [Page, number, [number, number, number], number, number, number][]).map(([page, seed, p, yaw, size, start], i) => {
    const s = sheet(phase, page, seed, { size, curl: 0.34, paper: 0.2, ink: 0.95 });
    s.mesh.rotation.order = 'YXZ';
    scene.add(s.mesh);
    return { ...s, p, yaw, start, i };
  });

  // Circle and square in the air, set out with compass and rule.
  const Z = 0.95;
  const rings = [
    glowLine(arc(0, 0, Z, 3.3, Math.PI / 2, Math.PI * 2.5), 0.022, 1.5), glowLine([V(-2.72, -3.3, Z), V(2.72, -3.3, Z), V(2.72, 2.14, Z), V(-2.72, 2.14, Z), V(-2.72, -3.3, Z)], 0.02, 1.3),
    glowLine(arc(0, 0, Z, 2.0, Math.PI, Math.PI * 3), 0.012, 0.9), glowLine(arc(0, -0.58, Z, 2.72, 0.3, 2.84), 0.012, 0.8), glowLine(arc(0, 0, Z, 4.15, -0.4, 1.5), 0.012, 0.7), glowLine(arc(0, 0, Z, 4.15, 2.74, 4.64), 0.012, 0.7),
    glowLine([V(0, -4.6, Z), V(0, 4.6, Z)], 0.009, 0.7), glowLine([V(-3.9, 0, Z), V(3.9, 0, Z)], 0.009, 0.7), glowLine([V(-2.72, -3.3, Z), V(2.72, 2.14, Z)], 0.008, 0.5), glowLine([V(2.72, -3.3, Z), V(-2.72, 2.14, Z)], 0.008, 0.5),
  ];
  rings.forEach((r) => scene.add(r.mesh));
  scene.add(beam(phase, [-5, 10, -4], [2.4, -5, 3], 0.7, 2.8, 0.22).mesh, beam(phase, [-2.5, 11, -5], [5, -5, 1], 0.5, 2, 0.16).mesh);
  scene.add(dust(phase, { count: 3000, centre: [0, 0, 5], box: [11, 13, 20], size: 0.026, bright: 0.95 }).mesh);
  key.position.set(-5, 8, 9);
  rim.position.set(5, 4, -5);
  lamp.position.set(2.2, -2.2, 5);
  lamp.intensity = 1.4;
  lens.bloom = 0.34;
  const aim = V(0, 0);

  return Object.assign(stage, {
    update(frame: number, frames: number) {
      const t = clamp(frame / Math.max(1, frames - 1));
      const time = frame / 30;
      const seconds = frames / 30;
      phase.uTime.value = time;
      // The camera comes first: the pages fade by their distance from it.
      const go = smooth(0, 0.6, t);
      const z = lerp(20.4, 14.3, smooth(-0.04, 0.3, t)) + 2.9 * smooth(0.5, 1, t);
      camera.position.set(lerp(-0.1, -0.4, go) + 3.0 * smooth(0.55, 1, t), lerp(0.4, 0.3, go) + 1.5 * smooth(0.55, 1, t), z);
      aim.set(0, lerp(0.35, -0.7, go), 0);
      camera.lookAt(aim);
      pages.forEach(({ mesh, draw, bright, fade, p, yaw, start, i }) => {
        draw.value = i ? smooth(start - 0.06, start + 0.24, t) : 0.62 + 0.4 * smooth(0, 0.14, t);
        // Later the nearest pages drift out of the way of the works.
        const wide = i < 5 ? 1 + 0.75 * smooth(0.3, 0.6, t) : 1;
        mesh.position.set(p[0] * wide + 0.06 * Math.sin(time * 0.6 + i), p[1] + 0.1 * Math.sin(time * 0.5 + i * 2), p[2]);
        mesh.rotation.set(0.05 * Math.sin(time * 0.45 + i), yaw + 0.07 * Math.sin(time * 0.4 + i * 1.7), 0.05 * Math.sin(i * 2.3));
        bright.value = 0.95;
        // A page the camera is about to pass through turns aside and fades.
        const near = camera.position.z - p[2];
        fade.value = smooth(0.7, 3.2, near);
        if (i === 0) (mesh.rotation.y += 1.15 * smooth(0.1, 0.32, t)), (mesh.position.x -= 1.9 * smooth(0.1, 0.32, t));
      });
      rings.forEach((r, i) => {
        r.draw.value = smooth(0.07 + i * 0.01, 0.25 + i * 0.012, t);
        r.bright.value = [1.5, 1.3, 0.9, 0.8, 0.7, 0.7, 0.7, 0.7, 0.5, 0.5][i]! * lerp(1, 0.4, smooth(0.62, 0.8, t));
      });
      phase.uDraw.value = smooth(0.06, 0.34, t);
      phase.uInk.value = 1.2 * (1 - smooth(0.62, 0.68, t));
      phase.uFront.value = t < 0.67 ? lerp(-6.5, 5.4, smooth(0.4, 0.66, t)) : 1e4;
      // Slow at first, then every wheel falls into step.
      const s = time - 0.44 * seconds;
      works.spin(0.2 + (s > 0 ? 0.42 * (s - 1.1 * (1 - Math.exp(-s / 1.1))) : 0));
      lens.focus = lerp(4.2, camera.position.distanceTo(aim) - 0.6, smooth(0.1, 0.42, t));
      lens.blur = lerp(0.4, 0.34, go);
      lens.sun.set(-5, 11, -8);
    },
  });
}
