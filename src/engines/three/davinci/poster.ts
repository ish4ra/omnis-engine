// Close-ups of the machines for thumbnails, on pure black. Each is drawn twice:
// once lit, and once as a white shape (`matte`), so it can be cut out exactly.
import * as THREE from 'three';
import type { World } from '../blood/world.ts';
import { clockwork } from './clockwork.ts';
import { Workshop } from './kit.ts';
import { knightModel } from './knight.ts';
import { makePhase } from './materials.ts';
import { chuteModel } from './parachute.ts';
import { V } from './parts.ts';
import { screwModel } from './screw.ts';
import { makeStage, type Stage } from './set.ts';
import { tankModel } from './tank.ts';

type Setup = { root: THREE.Object3D; from: [number, number, number]; to: [number, number, number]; fov?: number; light?: (stage: Stage) => void };

function knight(grip: number, look: number, pull = 1) {
  const phase = makePhase();
  phase.uHot.value = 1;
  const gone = makePhase();
  gone.uFront.value = -1e3;
  const k = knightModel(new Workshop(phase), new Workshop(gone), false);
  k.pose(pull, look, 0.98, grip);
  return k.root;
}
/** Fire inside the helmet, so its gears blaze where a face would be. */
const fire = ({ scene, key, rim, lamp }: Stage, power: number) => {
  const inside = new THREE.PointLight('#FF9A2E', power, 3.2, 1.6);
  inside.position.set(0.05, 2.95, 1.25);
  const glow = new THREE.PointLight('#FFB347', power * 0.8, 4, 1.6);
  glow.position.set(0, 0.2, 1.7);
  scene.add(inside, glow);
  key.position.set(-6, 6, 6);
  key.intensity = 3.6;
  rim.color.set('#FFB25A');
  rim.position.set(6, 5, -4);
  rim.intensity = 2.6;
  lamp.position.set(-4, 3, -2.5);
  lamp.color.set('#7FB8FF');
  lamp.intensity = 50;
};
const warm = ({ key, rim, lamp }: Stage) => {
  key.position.set(-5, 8, 9);
  key.intensity = 4.6;
  rim.color.set('#FFB25A');
  rim.position.set(5, 6, -6);
  rim.intensity = 5;
  lamp.position.set(4, 0, 6);
  lamp.intensity = 16;
};

export const POSTERS = {
  helmet: () => ({ root: knight(0.1, -0.18), from: [-0.7, 2.35, 9.2], to: [0.1, 2.45, 0], fov: 24, light: (s) => fire(s, 22) }),
  robot: () => ({ root: knight(0.1, -0.22), from: [-2, 0.2, 21], to: [0.75, 0.75, 0], fov: 24, light: (s) => fire(s, 13) }),
  screw: () => {
    const m = screwModel(new Workshop(makePhase()));
    m.apart(0);
    m.spin(3.3);
    return { root: m.root, from: [-5, 4.6, 18], to: [0, 2.6, 0], fov: 32, light: warm };
  },
  tank: () => {
    const m = tankModel(new Workshop(makePhase()));
    m.open(0);
    return { root: m.root, from: [-6, 3.4, 25], to: [0, 2, 0], fov: 32, light: warm };
  },
  chute: () => {
    const m = chuteModel(new Workshop(makePhase()));
    m.billow(1.2, 1);
    m.root.rotation.set(0.06, 0.5, -0.12);
    return { root: m.root, from: [0, -4.5, 21], to: [0, 0, 0], fov: 32, light: warm };
  },
  gears: () => {
    const m = clockwork(
      new Workshop(makePhase()),
      [
        { root: [0, 0], teeth: 30, m: 0.1, z: 0, thick: 0.26, kind: 'gold', spokes: 6 },
        { from: 0, way: 0.8, teeth: 16, m: 0.1, z: 0, thick: 0.3, kind: 'bronze' },
        { from: 0, way: 2.6, teeth: 22, m: 0.1, z: 0, thick: 0.26, kind: 'brass', spokes: 5 },
        { from: 0, way: -1.2, teeth: 18, m: 0.1, z: 0, thick: 0.28, kind: 'gold', spokes: 5 },
        { from: 0, way: -2.6, teeth: 14, m: 0.1, z: 0, thick: 0.3, kind: 'bronze' },
      ],
      [-0.2, 0.3],
    );
    m.spin(0.3);
    return { root: m.root, from: [-2, -1, 21], to: [0.1, 0, 0], fov: 32, light: warm };
  },
} satisfies Record<string, () => Setup>;
export type Poster = keyof typeof POSTERS;

export function buildPoster(name: Poster, matte: boolean): World {
  const { root, from, to, fov = 32, light }: Setup = POSTERS[name]();
  const stage = makeStage({ fov, fog: 0, reach: 7, cool: 1.2 });
  const { scene, camera, lens } = stage;
  scene.background = new THREE.Color(0);
  scene.fog = null;
  scene.add(root);
  light?.(stage);
  camera.position.set(...from);
  const aim = V(...to);
  camera.lookAt(aim);
  Object.assign(lens, { focus: camera.position.distanceTo(aim), blur: 0.05, bloom: 0.5, shafts: 0, exposure: 1.15 });
  if (matte) {
    // Drawing lines and glass are not part of the solid shape.
    scene.traverse((o) => o instanceof THREE.Mesh && (!(o.material instanceof THREE.MeshStandardMaterial) || o.material.transparent) && (o.visible = false));
    scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide });
    Object.assign(lens, { blur: 0, bloom: 0, exposure: 60, ao: 0 });
  }
  return stage;
}
