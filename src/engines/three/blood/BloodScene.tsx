import type { ReactNode } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import * as THREE from 'three';
import type { Plan } from '../../../plan/schema.ts';
import { Callout } from '../Callout.tsx';
import { buildArtery } from './artery.ts';
import { Cinema } from './Cinema.tsx';
import { buildEnzyme } from './enzyme.ts';
import { buildFangs } from './fangs.ts';
import { buildFibrin } from './fibrin.ts';
import { buildOrgans } from './organs.ts';
import type { World } from './world.ts';

type Model = Extract<Plan['scenes'][number], { engine: 'three' }>['model'];
const clampBoth = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const CROSS = 16;
/** Scene 5: the clot gives way, then the view leaves the artery for the whole circulation. */
function Aftermath({ frames }: { frames: number }) {
  // The second sentence names the kidneys, so the organs arrive just ahead of it.
  const frame = useCurrentFrame();
  const cut = Math.round(frames * 0.36);
  return (
    <>
      {frame < cut + CROSS && <Cinema build={() => buildFibrin(true)} frames={cut + CROSS} />}
      {frame >= cut && (
        <AbsoluteFill style={{ opacity: interpolate(frame, [cut, cut + CROSS], [0, 1], clampBoth) }}>
          <Cinema build={buildOrgans} frames={frames - cut} offset={cut} />
        </AbsoluteFill>
      )}
    </>
  );
}

/** Seen from inside the bloodstream. Cells, molecules and organs are illustrations, not to scale. */
export function BloodScene({ model, frames, labels = true }: { model: Model; frames: number; labels?: boolean }) {
  const name = (text: string, colour: string, x: number, y: number, show: [number, number]) => (world: World, frame: number): ReactNode =>
    labels && <Callout world={world as World & { anchor: THREE.Vector3 }} at={frame / Math.max(1, frames - 1)} {...{ x, y, text, colour, show }} />;
  if (model === 'blood-artery') return <Cinema build={buildArtery} frames={frames} />;
  if (model === 'blood-fangs') return <Cinema build={buildFangs} frames={frames} />;
  if (model === 'blood-enzyme') return <Cinema build={buildEnzyme} frames={frames} overlay={name('PROCOAGULANT ENZYMES', '#5BF08F', 64, 190, [0.1, 0.94])} />;
  if (model === 'blood-fibrin') return <Cinema build={() => buildFibrin()} frames={frames} overlay={name('FIBRIN CLOT', '#FFD27A', 64, 190, [0.5, 0.97])} />;
  return <Aftermath frames={frames} />;
}
