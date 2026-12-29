// Scene 1: a dive down a living artery, among hundreds of tumbling red cells.
import * as THREE from 'three';
import { makeCells, makeLanes, makeSpin } from './cells.ts';
import { fbm, smooth, stream } from './noise.ts';
import { dots, makeLook } from './organic.ts';
import { Path, tubeWall, wallMaterial } from './vessel.ts';
import { makeLens, type World } from './world.ts';

const R = 5.2;

export function buildArtery(): World {
  const look = makeLook();
  const camera = new THREE.PerspectiveCamera(74, 1080 / 1920, 0.12, 170);
  const scene = new THREE.Scene();
  scene.background = look.uFog.value;
  const path = new Path([[0, 0, 14], [0.3, 0.2, 0], [2.4, 1.6, -18], [-1.8, 3.4, -38], [-5.2, 0.2, -60], [0.8, -3.6, -84], [5, 0.4, -108], [2, 3, -134]]);
  const wall = new THREE.Mesh(
    tubeWall(path, { radius: R, seed: 3, folds: 0.3, steps: 620, around: 170 }),
    wallMaterial(look, {
      // The wall swells with each pulse travelling down it.
      vertBody: 'p -= n * 0.16 * sin(p.z * 0.22 + uTime * 5.98);',
    }),
  );
  scene.add(wall);

  const SPAN = path.length;
  const lanes = makeLanes(SPAN, R * 0.94, 11, 2.9, 0.56);
  const cells = makeCells(look, camera, lanes.length, 5);
  const spin = makeSpin(lanes.length, 6);
  scene.add(cells.mesh);

  const rnd = stream(9);
  const MOTES = 700;
  const motes = Array.from({ length: MOTES }, () => ({ r: Math.sqrt(rnd()) * R * 0.92, a: rnd() * 6.28, s: rnd() * SPAN, v: 0.6 + rnd() * 0.5, size: 0.03 + rnd() ** 3 * 0.11, warm: rnd() }));
  const plasma = dots(look, MOTES);
  scene.add(plasma.points);

  const lens = Object.assign(makeLens(), { focus: 6.5, blur: 0.42, bloom: 0.32, shafts: 0.6, exposure: 0.74 });
  const p = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();

  return {
    scene,
    camera,
    lens,
    update(frame, frames) {
      const time = frame / 30;
      const t = frame / Math.max(1, frames - 1);
      look.uTime.value = time;
      // Dive fast, ease into the flow, then speed away towards the next scene.
      const go = 9 + SPAN * 0.42 * (0.52 * t + 0.48 * (1 - (1 - t) ** 2.4)) + 5 * smooth(0.86, 1, t);
      path.at(go, 0.9 + 0.5 * Math.sin(time * 0.5), time * 0.34 + 1, eye);
      camera.position.copy(eye);
      path.at(go + 11, 0.5, 2.2 - time * 0.2, target);
      camera.up.set(Math.sin(0.22 * Math.sin(time * 0.42)), Math.cos(0.22 * Math.sin(time * 0.42)), 0);
      camera.lookAt(target);
      // The heart pushes: flow surges once a beat.
      const flow = time * 7.2 + 0.55 * Math.sin(time * 5.98);
      lanes.forEach((c, i) => {
        const along = (((c.offset + flow * c.speed) % SPAN) + SPAN) % SPAN;
        const wobble = fbm(i * 1.7, time * 0.35, 3.1, 2);
        path.at(along, c.radius + wobble * 0.45, c.angle + wobble * 0.18, p);
        // Cells just in front of the lens fold away, so none blocks the view.
        const near = p.distanceTo(eye);
        cells.place(i, p, spin(i, time), c.size * smooth(1.3, 3.5, near), 0.12 * (c.radius / R));
      });
      cells.flush();
      motes.forEach((m, i) => {
        path.at((m.s + flow * m.v) % SPAN, m.r, m.a + time * 0.1, p);
        plasma.set(i, p.x, p.y, p.z, 1.6, 0.55 + 0.5 * m.warm, 0.3 + 0.25 * m.warm, m.size);
      });
      plasma.flush();
      path.at(go + 5, 2.4, 1.1, look.uKey.value);
      path.at(go + 3, 4, 4.2, look.uFill.value);
      path.at(Math.min(SPAN, go + 34), 0, 0, look.uBack.value);
      path.at(Math.min(SPAN, go + 40), 0, 0, lens.sun);
    },
  };
}
