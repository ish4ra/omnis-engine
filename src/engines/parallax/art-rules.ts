// What makes a painted plane usable. Pure, so it can be tested.
import { FRAME, OVERSCAN } from './camera.ts';

export const PLANE = { width: Math.round(FRAME.width * (1 + 2 * OVERSCAN)), height: Math.round(FRAME.height * (1 + 2 * OVERSCAN)) };

export type PlaneFacts = {
  /** Size of the image as supplied. */
  width: number;
  height: number;
  /** Shares of the fitted plane, 0 to 1. */
  clear: number;
  solid: number;
  /** Empty space between the paint and each edge, as a share of that side. */
  gap: { left: number; right: number; bottom: number };
};

/** Lists every fault. `loose` allows paint that deliberately stops near an edge. */
export function planeFaults(f: PlaneFacts, farthest: boolean, loose = false): string[] {
  const faults: string[] = [];
  if (f.width < PLANE.width || f.height < PLANE.height)
    faults.push(`it is ${f.width}x${f.height}, but at least ${PLANE.width}x${PLANE.height} is needed`);
  if (farthest) {
    if (f.solid < 0.999) faults.push('it is the farthest plane, so it must be fully opaque');
    return faults;
  }
  if (f.clear > 0.9999) faults.push('it is empty');
  else if (f.clear < 0.03) faults.push('it has no transparent background, so it would hide the planes behind it');
  else if (!loose)
    for (const [side, gap] of Object.entries(f.gap))
      // Paint that nearly reaches an edge was meant to: movement would show the gap.
      if (gap > 0 && gap < 0.08) faults.push(`it stops ${(gap * 100).toFixed(1)}% short of the ${side} edge`);
  return faults;
}
