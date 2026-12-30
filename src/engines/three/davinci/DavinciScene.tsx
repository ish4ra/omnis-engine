import type { ReactNode } from 'react';
import type * as THREE from 'three';
import { DAVINCI_MODELS } from '../../../plan/schema.ts';
import { Cinema } from '../blood/Cinema.tsx';
import type { World } from '../blood/world.ts';
import { Callout } from '../Callout.tsx';
import { buildCodex } from './codex.ts';
import { buildConstellation } from './constellation.ts';
import { buildKnight } from './knight.ts';
import { buildParachute } from './parachute.ts';
import { buildScrew } from './screw.ts';
import { buildTank } from './tank.ts';

type Model = (typeof DAVINCI_MODELS)[number];
export const isDavinci = (model: string): model is Model => (DAVINCI_MODELS as readonly string[]).includes(model);

type Shot = { build: () => World; name?: { text: string; x: number; y: number; show: [number, number] } };
const SHOTS: Record<Model, Shot> = {
  'davinci-codex': { build: buildCodex },
  'davinci-screw': { build: buildScrew, name: { text: 'AERIAL SCREW • 1480s', x: 64, y: 190, show: [0.3, 0.96] } },
  'davinci-tank': { build: buildTank, name: { text: 'ARMORED TANK • 1487', x: 64, y: 190, show: [0.24, 0.96] } },
  'davinci-knight': { build: buildKnight, name: { text: 'MECHANICAL KNIGHT • 1495', x: 64, y: 190, show: [0.22, 0.96] } },
  'davinci-parachute': { build: buildParachute, name: { text: 'PYRAMID PARACHUTE • 1485', x: 64, y: 190, show: [0.22, 0.96] } },
  'davinci-constellation': { build: buildConstellation },
};

/** Leonardo's machines, rebuilt from his drawings. Sizes and speeds are illustrations. */
export function DavinciScene({ model, frames, labels = true }: { model: Model; frames: number; labels?: boolean }) {
  const { build, name } = SHOTS[model];
  const overlay = (world: World, frame: number): ReactNode =>
    labels && name && <Callout world={world as World & { anchor: THREE.Vector3 }} at={frame / Math.max(1, frames - 1)} {...name} colour="#F5C26B" />;
  return <Cinema key={model} build={build} frames={frames} overlay={overlay} />;
}
