// The workshop at night: lights, fog, timber walls and one tall window.
import * as THREE from 'three';
import type { World } from '../blood/world.ts';
import { makeLens } from '../blood/world.ts';
import { at, Kit, Workshop } from './kit.ts';
import { makePhase, studio } from './materials.ts';
import { addFloor, ring, rod, timber } from './parts.ts';

export const OBSIDIAN = new THREE.Color('#0A0806');

export type Stage = World & { key: THREE.DirectionalLight; rim: THREE.DirectionalLight; lamp: THREE.PointLight };

/** An empty dark stage with a warm key light, a cool rim and a studio for metal to reflect. */
export function makeStage({ fov = 30, fog = 0.02, reach = 7, warm = 1, cool = 1 } = {}): Stage {
  const scene = new THREE.Scene();
  scene.background = OBSIDIAN.clone();
  scene.fog = new THREE.FogExp2(OBSIDIAN.clone().lerp(new THREE.Color('#3A2412'), 0.1), fog);
  scene.environment = studio(warm, cool);
  const key = new THREE.DirectionalLight('#FFDDB0', 3.6 * warm);
  key.position.set(-6, 10, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 40 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 3;
  const rim = new THREE.DirectionalLight('#C4D2DC', 1.1 * cool);
  rim.position.set(5, 6, -8);
  const lamp = new THREE.PointLight('#FFAE62', 9, 14, 1.8);
  lamp.position.set(3, 3, 3);
  scene.add(key, key.target, rim, rim.target, lamp);
  const camera = new THREE.PerspectiveCamera(fov, 1080 / 1920, 0.3, 120);
  const lens = Object.assign(makeLens(), { blur: 0.35, bloom: 0.42, shafts: 0.12, ao: 0.85, aoReach: 0.55, exposure: 1 });
  return { scene, camera, lens, shadows: true, key, rim, lamp, update: () => {} };
}

/** Floor, back wall, roof beams and a leaded window. Always solid, whatever the machine is doing. */
export function addWorkshop(stage: Stage, { back = -8, floor = 0, roof = 9.6 } = {}) {
  const phase = makePhase();
  const shop = new Workshop(phase);
  const kit = new Kit(77);
  addFloor(kit, 22, 20, floor, 5, 'oakDark');
  const wall = -back;
  kit.add('stone', timber(26, 24, 0.5), at(0, floor + 9, -wall - 0.4), false);
  for (let x = -9; x <= 9; x += 3) kit.add('oakDark', timber(0.55, 22, 0.5), at(x, floor + 9, -wall), false);
  for (const y of [3.1, 6.6, 11.4]) kit.add('oakDark', timber(0.5, 24, 0.55), at(0, floor + y, -wall + 0.12, 0, 0, Math.PI / 2), false);
  for (const s of [-1, 1]) for (let x = -7.5; x <= 7.5; x += 6) kit.add('oakDark', timber(0.32, 3.6, 0.3), at(x + s * 0.75, floor + 4.9, -wall + 0.1, 0, 0, s * 0.42), false);
  for (const z of [-5, -1.5, 2]) kit.add('oakDark', timber(0.55, 24, 0.6), at(0, floor + roof, z, 0, 0, Math.PI / 2), false);
  // The window: lead bars and an arch in front of the light.
  const [wx, wy, w, h] = [-2.6, floor + 6.1, 2.3, 4.2];
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.25, 0.52) }));
  glow.position.set(wx, wy, -wall - 0.1);
  for (let i = -2; i <= 2; i++) kit.add('ironDark', rod(0.035, h), at(wx + (i * w) / 5, wy, -wall + 0.02), false);
  for (let i = -4; i <= 4; i++) kit.add('ironDark', rod(0.035, w), at(wx, wy + (i * h) / 9, -wall + 0.02, 0, 0, Math.PI / 2), false);
  for (const s of [-1, 1]) kit.add('oak', timber(0.3, h + 0.5, 0.4), at(wx + (s * (w + 0.3)) / 2, wy, -wall + 0.1), false), kit.add('oak', timber(0.3, w + 0.6, 0.4), at(wx, wy + (s * (h + 0.3)) / 2, -wall + 0.1, 0, 0, Math.PI / 2), false);
  // Things hung on the wall and left leaning: hoops, poles and spare wheels.
  for (const [x, y, r] of [[2.2, 5.2, 0.95], [4.0, 4.6, 0.7], [3.3, 2.0, 1.1]] as const) {
    kit.add('oak', ring(r, 0.09), at(x, floor + y, -wall + 0.45), false);
    for (let i = 0; i < 4; i++) kit.add('oak', timber(0.09, r * 2, 0.07), at(x, floor + y, -wall + 0.45, 0, 0, (i * Math.PI) / 4), false);
  }
  for (let i = 0; i < 6; i++) kit.add('oakPale', rod(0.06, 5.4), at(5.2 + i * 0.22, floor + 2.6, -wall + 1.1 - i * 0.05, -0.16, 0, 0.05 * (i - 2)), false);
  const built = kit.build(shop);
  stage.scene.add(built, glow);
  stage.lens.sun.set(wx, wy, -wall);
  return { built, glow };
}
