import type { ReactNode } from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import * as THREE from 'three';
import { fontById, palette } from '../../../brand.ts';
import type { Plan } from '../../../plan/schema.ts';
import { buildArtery } from './artery.ts';
import { Cinema } from './Cinema.tsx';
import { buildEnzyme } from './enzyme.ts';
import { buildFangs } from './fangs.ts';
import { buildFibrin } from './fibrin.ts';
import { buildOrgans } from './organs.ts';
import type { World } from './world.ts';

type Model = Extract<Plan['scenes'][number], { engine: 'three' }>['model'];
const clampBoth = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** A short name joined by a fine line to the thing it names, wherever that moves. */
function Callout({ world, at, x, y, text, colour, show }: { world: World & { anchor: THREE.Vector3 }; at: number; x: number; y: number; text: string; colour: string; show: [number, number] }) {
  const open = interpolate(at, [show[0], show[0] + 0.07], [0, 1], { ...clampBoth, easing: Easing.out(Easing.cubic) }) * interpolate(at, [show[1] - 0.05, show[1]], [1, 0], clampBoth);
  if (open <= 0) return null;
  const p = world.anchor.clone().project(world.camera);
  const [px, py] = [(p.x * 0.5 + 0.5) * 1080, (0.5 - p.y * 0.5) * 1920];
  const font = fontById('noto-800');
  const [sx, sy] = [x + 26, y + 74];
  const draw = Math.hypot(px - sx, py - sy);
  return (
    <AbsoluteFill>
      <svg width={1080} height={1920} style={{ position: 'absolute', filter: 'drop-shadow(0 0 6px rgba(0,0,0,.65))' }}>
        <line x1={px} y1={py} x2={sx} y2={sy} stroke={colour} strokeWidth={3} strokeDasharray={draw} strokeDashoffset={draw * (1 - open)} />
        <circle cx={px} cy={py} r={9 * open} fill={colour} />
        <circle cx={px} cy={py} r={20 * open} fill="none" stroke={colour} strokeWidth={2.5} opacity={0.7} />
      </svg>
      <div style={{ position: 'absolute', left: x, top: y, opacity: open, transform: `translateY(${(1 - open) * 12}px)`, padding: '13px 26px 14px', borderRadius: 10, background: 'rgba(10,5,8,.66)', border: `2px solid ${colour}`, color: palette.light, fontFamily: `'${font.family}', sans-serif`, fontWeight: font.weight, fontSize: 38, lineHeight: 1.2, letterSpacing: '0.07em', whiteSpace: 'nowrap', boxShadow: '0 8px 30px rgba(0,0,0,.45)' }}>
        {text}
      </div>
    </AbsoluteFill>
  );
}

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
