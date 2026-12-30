// Toothed wheels cut the way a Renaissance workshop would draw them, sized so
// that any two with the same module mesh.
import * as THREE from 'three';

export const pitchRadius = (teeth: number, module: number) => (teeth * module) / 2;

/**
 * The turn of a driven wheel whose driver has turned by `turn`.
 * `way` is the direction from the driver's centre to the driven wheel's centre.
 * A tooth of one always meets a gap of the other.
 */
export const meshTurn = (turn: number, teeth: number, driven: number, way: number) => way + Math.PI + ((way - turn) * teeth - Math.PI) / driven;

/** Outline of a toothed wheel. Tooth 0 is centred on angle 0. */
export function gearOutline(teeth: number, module: number): THREE.Vector2[] {
  const r = pitchRadius(teeth, module);
  const [root, tip] = [r - 1.15 * module, r + 0.95 * module];
  const pitch = (Math.PI * 2) / teeth;
  const out: THREE.Vector2[] = [];
  // Half the tooth's width, as a share of the pitch, at rising heights: full at the root, rounded at the tip.
  const side = [[0, 0.345], [0.1, 0.305], [0.3, 0.282], [0.55, 0.238], [0.78, 0.18], [0.93, 0.128], [1, 0.082]] as const;
  for (let i = 0; i < teeth; i++) {
    const a = i * pitch;
    const put = (h: number, w: number) => out.push(new THREE.Vector2(Math.cos(a + w * pitch), Math.sin(a + w * pitch)).multiplyScalar(root + (tip - root) * h));
    for (const [h, w] of side) put(h, -w);
    for (const [h, w] of [...side].reverse()) put(h, w);
  }
  return out;
}

export type GearOptions = {
  teeth: number;
  module: number;
  thick: number;
  /** Radius of the axle hole. */
  bore?: number;
  /** Openings between spokes. None gives a solid disc. */
  spokes?: number;
  /** Outer and inner edge of the openings, as shares of the root radius. */
  window?: [number, number];
  bevel?: number;
};

/** A spur gear about the z axis, centred on the origin. */
export function gear({ teeth, module, thick, bore = module, spokes = 0, window = [0.8, 0.34], bevel = module * 0.09 }: GearOptions) {
  const shape = new THREE.Shape(gearOutline(teeth, module));
  const root = pitchRadius(teeth, module) - 1.15 * module;
  shape.holes.push(new THREE.Path().absarc(0, 0, bore, 0, Math.PI * 2, true));
  for (let i = 0; i < spokes; i++) {
    const [outer, inner] = [root * window[0], root * window[1]];
    const step = (Math.PI * 2) / spokes;
    // Spokes keep the same width along their length.
    const half = root * 0.085;
    const [a0, a1] = [i * step, (i + 1) * step];
    const [wo, wi] = [Math.asin(half / outer), Math.asin(Math.min(0.9, half / inner))];
    if (a1 - wi - (a0 + wi) < 0.05) continue;
    const hole = new THREE.Path();
    hole.absarc(0, 0, outer, a0 + wo, a1 - wo, false);
    hole.absarc(0, 0, inner, a1 - wi, a0 + wi, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, thick - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 40 });
  g.translate(0, 0, -(thick / 2 - bevel));
  return g;
}

/** Holes and positions of a lantern pinion: two discs joined by round staves, about the z axis. */
export function lantern(staves: number, radius: number, length: number, thick: number) {
  const disc = new THREE.CylinderGeometry(radius * 1.24, radius * 1.24, thick, 40).rotateX(Math.PI / 2);
  const stave = new THREE.CylinderGeometry(radius * 0.15, radius * 0.15, length, 12).rotateX(Math.PI / 2);
  return {
    discs: [-1, 1].map((s) => ({ g: disc, z: (s * (length - thick)) / 2 })),
    staves: Array.from({ length: staves }, (_, i) => ({ g: stave, x: Math.cos((i / staves) * Math.PI * 2) * radius, y: Math.sin((i / staves) * Math.PI * 2) * radius })),
  };
}
