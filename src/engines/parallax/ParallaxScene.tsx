import { AbsoluteFill, Easing, Img, interpolate, random, staticFile, useCurrentFrame } from 'remotion';
import type { ParallaxSceneSpec } from '../../plan/schema.ts';
import { FRAME, mix, OVERSCAN, ownMotion, planeTransform } from './camera.ts';

export type ArtFiles = Record<string, string>;

export function ParallaxScene({ scene, frames, art }: { scene: ParallaxSceneSpec; frames: number; art: ArtFiles }) {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, Math.max(1, frames - 1)], [0, 1], { easing: Easing.inOut(Easing.sin), extrapolateRight: 'clamp' });
  const pose = mix(scene.camera, t);
  // Mist hangs behind the nearest plane, so the foreground stays crisp.
  const mistAfter = scene.layers.length - 2;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      {scene.layers.map((layer, i) => {
        const { x, y, scale } = planeTransform(pose, layer.depth);
        // Same easing as the camera, so the edge check covers both together.
        const own = ownMotion(layer, t, frame);
        const file = art[`${scene.id}/${layer.art}`];
        if (!file) throw new Error(`No artwork for ${scene.id}/${layer.art}`);
        return (
          <AbsoluteFill key={layer.art}>
            <Img
              src={staticFile(file)}
              style={{
                position: 'absolute',
                left: -FRAME.width * OVERSCAN,
                top: -FRAME.height * OVERSCAN,
                width: FRAME.width * (1 + 2 * OVERSCAN),
                height: FRAME.height * (1 + 2 * OVERSCAN),
                transform: `translate(${x + own.x}px, ${y + own.y}px) scale(${scale})`,
              }}
            />
            {i === mistAfter && <Mist amount={scene.mist} tone={scene.mistTone} seed={scene.id} />}
          </AbsoluteFill>
        );
      })}
      <Dust amount={scene.dust} seed={scene.id} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 85% 75% at 50% 45%, transparent 55%, rgba(0,0,0,.5)), linear-gradient(transparent 48%, rgba(0,0,0,.42) 72%, rgba(0,0,0,.5))' }} />
    </AbsoluteFill>
  );
}

const MIST = { warm: '226,222,208', cool: '176,194,212' };

function Mist({ amount, tone, seed }: { amount: number; tone: keyof typeof MIST; seed: string }) {
  const frame = useCurrentFrame();
  return (
    <>
      {[0, 1, 2].map((i) => {
        const drift = (random(`${seed}m${i}`) - 0.5) * 900 + frame * (0.5 + i * 0.35) * (i % 2 ? -1 : 1);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: -500,
              top: 940 + i * 130,
              width: 2080,
              height: 420,
              opacity: amount * 0.42,
              transform: `translateX(${drift}px)`,
              background: `radial-gradient(ellipse 50% 50% at 50% 50%, rgba(${MIST[tone]},.62), rgba(${MIST[tone]},.22) 45%, transparent)`,
            }}
          />
        );
      })}
    </>
  );
}

function Dust({ amount, seed }: { amount: number; seed: string }) {
  const frame = useCurrentFrame();
  return (
    <>
      {Array.from({ length: Math.round(amount * 46) }, (_, i) => {
        const r = (k: string) => random(`${seed}d${i}${k}`);
        const size = 2 + r('s') * 5;
        const y = (((r('y') * 1920 - frame * (0.3 + r('v') * 0.9)) % 1920) + 1920) % 1920;
        const x = r('x') * 1080 + Math.sin(frame / (40 + r('w') * 50) + i) * 22;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              width: size,
              height: size,
              borderRadius: '50%',
              background: '#FFF1D0',
              opacity: (0.14 + r('o') * 0.4) * (0.7 + 0.3 * Math.sin(frame / 19 + i)),
              transform: `translate(${x}px, ${y}px)`,
            }}
          />
        );
      })}
    </>
  );
}
