// Shared pieces for the glowing science scenes.
import type { ReactNode } from 'react';
import { interpolate } from 'remotion';
import * as THREE from 'three';
import { fontById, palette } from '../../brand.ts';

export const CYAN = '#4FD8F5';
export const AMBER = palette.accent;

/** A soft round light, used by every glowing dot. */
export function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

/** Fades a label in and out over parts of the scene, 0 to 1. */
export const during = (t: number, from: number, to: number) =>
  interpolate(t, [from, from + 0.07, to - 0.05, to], [0, 1, 1, to >= 1 ? 1 : 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

export function Label({ x, y, colour, opacity, big, children }: { x: number; y: number; colour: string; opacity: number; big: string; children: ReactNode }) {
  const font = fontById('noto-800');
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity, color: palette.light, fontFamily: `'${font.family}'`, fontWeight: font.weight, textShadow: '0 2px 14px rgba(0,0,0,.9)', borderLeft: `5px solid ${colour}`, paddingLeft: 20 }}>
      <div style={{ fontSize: 31, lineHeight: 1.6 }}>{children}</div>
      <div style={{ fontSize: 42, lineHeight: 1.35, color: colour, letterSpacing: '0.01em' }}>{big}</div>
    </div>
  );
}
