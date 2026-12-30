// What every filmed 3D scene provides to the camera in Cinema.tsx.
import * as THREE from 'three';

export type Lens = {
  /** Distance in focus, and how quickly the rest softens. */
  focus: number;
  blur: number;
  bloom: number;
  /** Strength of light shafts, and the point they stream from. */
  shafts: number;
  sun: THREE.Vector3;
  exposure: number;
  tint: THREE.Color;
  /** Soft contact shadow in corners and joints: strength, and how far it reaches. Off unless set. */
  ao?: number;
  aoReach?: number;
};
export type World = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  lens: Lens;
  /** Lets lights cast shadows. Off unless set. */
  shadows?: boolean;
  /** Places everything for one frame. Must depend on nothing but its arguments. */
  update: (frame: number, frames: number) => void;
};
export const makeLens = (): Lens => ({ focus: 8, blur: 0.5, bloom: 0.7, shafts: 0.3, sun: new THREE.Vector3(0, 0, -60), exposure: 1, tint: new THREE.Color(1, 1, 1) });
