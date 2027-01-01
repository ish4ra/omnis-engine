import type { ReactNode } from 'react';
import type * as THREE from 'three';
import { NEURO_MODELS } from '../../../plan/schema.ts';
import { Cinema } from '../blood/Cinema.tsx';
import type { World } from '../blood/world.ts';
import { Callout } from '../Callout.tsx';
import { AMBER, CRIMSON, ICE } from './glass.ts';
import { buildAwakening, buildFear, buildLock, buildRelease, buildSwitch, pointAtLock, type NeuroWorld } from './scenes.ts';

type Model = (typeof NEURO_MODELS)[number];
export const isNeuro = (model: string): model is Model => (NEURO_MODELS as readonly string[]).includes(model);

type Label = { text: string; colour: string; x: number; y: number; show: [number, number]; second?: boolean };
type Shot = { build: (poster?: 'shorts' | 'tiktok') => NeuroWorld; labels?: Label[]; follow?: (world: NeuroWorld, t: number) => void };
const SHOTS: Record<Model, Shot> = {
  'neuro-awakening': { build: buildAwakening },
  'neuro-switch': { build: buildSwitch, labels: [{ text: 'BRAINSTEM • REM SWITCH', colour: ICE, x: 64, y: 190, show: [0.42, 0.97] }] },
  'neuro-lock': { build: buildLock, labels: [{ text: 'REM ATONIA • MUSCLE LOCK', colour: AMBER, x: 64, y: 190, show: [0.37, 0.97] }], follow: pointAtLock },
  'neuro-fear': {
    build: buildFear,
    labels: [
      { text: 'CONSCIOUS CORTEX', colour: ICE, x: 64, y: 150, show: [0.24, 0.96] },
      { text: 'AMYGDALA', colour: CRIMSON, x: 64, y: 1040, show: [0.54, 0.96], second: true },
    ],
  },
  'neuro-release': { build: buildRelease },
};

/** Inside the sleeping brain. Sizes, colours and the barriers themselves are illustrations. */
export function NeuroScene({ model, frames, labels = true, poster }: { model: Model; frames: number; labels?: boolean; poster?: 'shorts' | 'tiktok' }) {
  const shot = SHOTS[model];
  const overlay = (w: World, frame: number): ReactNode => {
    if (!labels || !shot.labels) return null;
    const world = w as NeuroWorld;
    const at = frame / Math.max(1, frames - 1);
    shot.follow?.(world, at);
    return shot.labels.map(({ second, ...label }) => <Callout key={label.text} world={{ ...world, anchor: second ? world.second : world.anchor } as World & { anchor: THREE.Vector3 }} at={at} {...label} />);
  };
  return <Cinema build={() => shot.build(poster)} frames={frames} overlay={overlay} />;
}
