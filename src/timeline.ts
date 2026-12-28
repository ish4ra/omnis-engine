// Turns timed words into frame ranges. Pure, so it can be tested.
import type { Alignment } from './captions/align.ts';
import { chunk, type Chunk } from './captions/chunk.ts';
import type { Plan } from './plan/schema.ts';

export const FPS = 30;
/** Each scene fades in over the previous one for this many frames. */
export const FADE = 12;

export type Timeline = { frames: number; scenes: { from: number; frames: number }[]; chunks: Chunk[] };

export function buildTimeline(plan: Plan, a: Alignment, duration: number): Timeline {
  const frames = Math.round(duration * FPS);
  const starts = plan.scenes.map((s, i) => {
    if (!i) return 0;
    const first = s.sentences[0]! - 1;
    // Cut inside the pause, just ahead of the words, so the picture leads the voice.
    const [gapStart, gapEnd] = [a.sentences[first - 1]!.end, a.sentences[first]!.start];
    return Math.round((gapStart + (gapEnd - gapStart) * 0.4) * FPS);
  });
  return {
    frames,
    scenes: starts.map((from, i) => ({ from, frames: (starts[i + 1] ?? frames) - from + (i < starts.length - 1 ? FADE : 0) })),
    chunks: chunk(a.words, plan.captionMaxWords),
  };
}
