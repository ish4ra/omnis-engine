import type { ReactNode } from 'react';
import { AbsoluteFill, Html5Audio, Img, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { fontById, palette, safe } from './brand.ts';
import { Captions } from './captions/Captions.tsx';
import { oneLine } from './captions/chunk.ts';
import type { ArtFiles } from './engines/parallax/ParallaxScene.tsx';
import { useFonts } from './fonts.ts';
import type { Plan } from './plan/schema.ts';
import { SceneView } from './SceneView.tsx';
import { FADE, type Timeline } from './timeline.ts';

export type VideoProps = {
  plan: Plan;
  timeline: Timeline;
  art: ArtFiles;
  audio: string | null;
  /** Shows the DRAFT tag. Only the draft commands turn it on. */
  draft?: boolean;
  /** Turned off only by the layout checks. */
  captions: boolean;
};

export const labelFont = fontById('noto-800');

function FadeIn({ skip, children }: { skip: boolean; children: ReactNode }) {
  const frame = useCurrentFrame();
  const opacity = skip ? 1 : interpolate(frame, [0, FADE], [0, 1], { extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
}

export function Video({ plan, timeline, art, audio, draft = false, captions }: VideoProps) {
  const frame = useCurrentFrame();
  const ready = useFonts([fontById(plan.captionFont), labelFont]);
  if (!ready) return null;
  const { watermark } = safe;
  return (
    <AbsoluteFill style={{ backgroundColor: palette.dark }}>
      {plan.scenes.map((scene, i) => {
        const { from, frames } = timeline.scenes[i]!;
        return (
          <Sequence key={scene.id} from={from} durationInFrames={frames} name={scene.id}>
            <FadeIn skip={i === 0}>
              <SceneView scene={scene} frames={frames} art={art} />
            </FadeIn>
          </Sequence>
        );
      })}
      <Img
        src={staticFile('omnis-watermark.svg')}
        style={{ position: 'absolute', left: watermark.x, top: watermark.y, height: watermark.iconHeight, filter: 'drop-shadow(0 0 3px rgba(0,0,0,.35))' }}
      />
      {captions && <Captions chunks={timeline.chunks} font={plan.captionFont} oneLine={oneLine(plan.captionMaxWords)} />}
      {draft && (
        <div style={{ position: 'absolute', left: 60, top: 1560, padding: '8px 22px', border: `3px solid ${palette.accent}`, color: palette.accent, background: 'rgba(8,10,14,.6)', font: '700 34px/1.2 sans-serif' }}>DRAFT</div>
      )}
      <AbsoluteFill style={{ backgroundColor: '#000', opacity: interpolate(frame, [timeline.frames - 15, timeline.frames - 1], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }} />
      {audio && <Html5Audio src={staticFile(audio)} />}
    </AbsoluteFill>
  );
}

