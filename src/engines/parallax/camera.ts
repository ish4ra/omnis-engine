// Pure camera maths, shared by the renderer and the plan validator.
export const FRAME = { width: 1080, height: 1920 };
/** Every plane is painted this much past each edge, as a share of the frame. */
export const OVERSCAN = 0.15;

export type CameraPose = { x: number; y: number; zoom: number };
export type CameraMove = { from: CameraPose; to: CameraPose };

/** depth 0 is the far sky and barely moves; 1 is nearest and moves fully. */
export function planeTransform(pose: CameraPose, depth: number) {
  return { x: -pose.x * depth, y: -pose.y * depth, scale: 1 + (pose.zoom - 1) * depth };
}

export const mix = (move: CameraMove, t: number): CameraPose => ({
  x: move.from.x + (move.to.x - move.from.x) * t,
  y: move.from.y + (move.to.y - move.from.y) * t,
  zoom: move.from.zoom + (move.to.zoom - move.from.zoom) * t,
});

/** Spare painted pixels at the tightest moment. Negative means an edge shows. */
export function spareMargin(move: CameraMove, depth: number): number {
  // Position and scale both change linearly, so the ends are the worst cases.
  return Math.min(
    ...[move.from, move.to].map((pose) => {
      const { x, y, scale } = planeTransform(pose, depth);
      const spare = (size: number, shift: number) => (size / 2) * (1 + 2 * OVERSCAN) * scale - size / 2 - Math.abs(shift);
      return Math.min(spare(FRAME.width, x), spare(FRAME.height, y));
    }),
  );
}
