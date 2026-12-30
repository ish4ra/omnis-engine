import { AbsoluteFill, Easing, interpolate } from 'remotion';
import * as THREE from 'three';
import { fontById, palette } from '../../brand.ts';
import type { World } from './blood/world.ts';

const clampBoth = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** A short name joined by a fine line to the thing it names, wherever that moves. */
export function Callout({ world, at, x, y, text, colour, show }: { world: World & { anchor: THREE.Vector3 }; at: number; x: number; y: number; text: string; colour: string; show: [number, number] }) {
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
