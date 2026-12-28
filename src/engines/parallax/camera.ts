// Pure camera maths, shared by the renderer and the plan validator.
export const FRAME = { width: 1080, height: 1920 };
/** Every plane is painted this much past each edge, as a share of the frame. */
export const OVERSCAN = 0.15;

export type CameraPose = { x: number; y: number; zoom: number };
export type CameraMove = { from: CameraPose; to: CameraPose };
/** A plane's own movement, on top of the camera's. */
export type OwnMotion = { travel: { x: number; y: number }; swell: number };

/** depth 0 is the far sky and barely moves; 1 is nearest and moves fully. */
export function planeTransform(pose: CameraPose, depth: number) {
  return { x: -pose.x * depth, y: -pose.y * depth, scale: 1 + (pose.zoom - 1) * depth };
}

export const mix = (move: CameraMove, t: number): CameraPose => ({
  x: move.from.x + (move.to.x - move.from.x) * t,
  y: move.from.y + (move.to.y - move.from.y) * t,
  zoom: move.from.zoom + (move.to.zoom - move.from.zoom) * t,
});

/** Where a plane has moved by itself: t is progress through the scene, frame drives the swell. */
export const ownMotion = ({ travel, swell }: OwnMotion, t: number, frame: number) => ({
  x: travel.x * t,
  y: travel.y * t + swell * Math.sin(frame / 46),
});

/** Spare painted pixels at the tightest moment. Negative means an edge shows. */
export function spareMargin(move: CameraMove, depth: number, own: OwnMotion = { travel: { x: 0, y: 0 }, swell: 0 }): number {
  // Position and scale both change linearly, so the ends are the worst cases.
  return Math.min(
    ...[move.from, move.to].map((pose, end) => {
      const { x, y, scale } = planeTransform(pose, depth);
      const spare = (size: number, shift: number) => (size / 2) * (1 + 2 * OVERSCAN) * scale - size / 2 - Math.abs(shift);
      return Math.min(spare(FRAME.width, x + own.travel.x * end), spare(FRAME.height, y + own.travel.y * end) - own.swell);
    }),
  );
}
