import { measureText } from '@remotion/layout-utils';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { captionOutline } from '../../brand/src/caption-outline.mjs';
import { captionStyle, fontById, safe } from '../brand.ts';
import type { Chunk } from './chunk.ts';

const LEFT = 60;
const GUTTER = 20;
const WIDTH = safe.tiktok.clearArea.w - LEFT - GUTTER;
/** Captions run larger than the type test, which used the brand sizes as they are. */
const SCALE = 1.34;

export function Captions({ chunks, font, oneLine }: { chunks: Chunk[]; font: string; oneLine: boolean }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const chunk = chunks.find((c) => t >= c.start && t < c.end);
  if (!chunk) return null;

  const f = fontById(font);
  let size = f.sizePx * SCALE;
  // Text that is too wide is made to fit; Sinhala words are never broken.
  const pieces = oneLine ? [chunk.words.map((w) => w.text).join(' ')] : chunk.words.map((w) => w.text);
  const widest = Math.max(
    ...pieces.map((text) => measureText({ text, fontFamily: f.family, fontWeight: f.weight, fontSize: size, validateFontIsLoaded: true }).width),
  );
  if (widest > WIDTH) size *= (WIDTH / widest) * 0.995;

  const active = chunk.words.findLastIndex((w) => t >= w.start);
  const enter = interpolate(t - chunk.start, [0, 0.12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div
      style={{
        position: 'absolute',
        left: LEFT,
        width: WIDTH,
        bottom: 1920 - safe.tiktok.clearArea.h + 28,
        fontFamily: `'${f.family}'`,
        fontWeight: f.weight,
        fontSize: size,
        whiteSpace: oneLine ? 'nowrap' : undefined,
        lineHeight: f.lineHeight,
        letterSpacing: captionStyle.letterSpacing,
        color: captionStyle.fill,
        textShadow: captionOutline(captionStyle.strokePx, captionStyle.strokeColor, captionStyle.softShadow),
        opacity: enter,
        transform: `translateY(${(1 - enter) * 10}px)`,
      }}
    >
      {chunk.words.map((w, i) => (
        <span key={i}>
          <span style={i === active ? { color: captionStyle.activeFill } : undefined}>{w.text}</span>
          {i < chunk.words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </div>
  );
}
