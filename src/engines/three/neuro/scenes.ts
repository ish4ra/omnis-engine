// Five shots of the same body. Shares of a scene (0 to 1) place every event.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../blood/noise.ts';
import { makeLens, type World } from '../blood/world.ts';
import { buildAnatomy, type State } from './anatomy.ts';
import { PLACES } from './brain.ts';
import { LEVELS, nerveAt } from './spine.ts';
import type { Grip, Seat } from './locks.ts';

/** When each group of barriers slams in scene 3, as a share of it. The plan's clicks use the same numbers. */
export const SNAPS = [0.34, 0.46, 0.57, 0.67, 0.77, 0.87] as const;
/** Scene 4: when the waking signal hits the barriers, and when fear erupts. */
export const HIT = 0.34;
export const FEAR = 0.5;
/** Scene 5: when the first barrier lets go. */
export const FREE = 0.1;

/** The group of barriers a level belongs to, and the small delay inside it. */
const group = (level: number) => Math.min(SNAPS.length - 1, level >> 1);
const delay = (level: number) => (level - group(level) * 2) * 0.07;
export const snapSecond = (level: number, seconds: number) => SNAPS[group(level)]! * seconds + delay(level);

/** Where the camera stands. Angles are in radians round the subject; 0 is its side, and a quarter turn its front. */
type Pose = { at: number; az: number; el: number; far: number; to: readonly [number, number, number] };
const POSE = {
  wide: { az: 0.92, el: 0.07, far: 17, to: [-0.05, -1.75, 0] },
  brain: { az: 0.55, el: 0.05, far: 9.4, to: [-0.05, -0.35, 0] },
  pons: { az: 0.5, el: 0.03, far: 5.5, to: [0.0, -1.32, 0] },
  spine: { az: 1.02, el: 0.06, far: 7.6, to: [-0.25, -5.3, 0] },
  climax: { az: 0.7, el: 0.03, far: 11.0, to: [0.05, -1.5, 0] },
  hero: { az: 0.78, el: 0.05, far: 17.5, to: [-0.15, -2.9, 0] },
} as const;

const keys = ['az', 'el', 'far'] as const;
/** Glides through poses without stopping at the ones in between. */
export function glide(poses: Pose[], t: number) {
  const n = poses.length;
  const i = Math.max(0, Math.min(n - 2, poses.findLastIndex((p) => t >= p.at)));
  const [a, b] = [poses[i]!, poses[i + 1]!];
  const span = b.at - a.at;
  const u = clamp((t - a.at) / span);
  const value = (get: (p: Pose) => number) => {
    const slope = (k: number) => (k <= 0 || k >= n - 1 ? 0 : (get(poses[k + 1]!) - get(poses[k - 1]!)) / (poses[k + 1]!.at - poses[k - 1]!.at));
    const [u2, u3] = [u * u, u * u * u];
    return (2 * u3 - 3 * u2 + 1) * get(a) + (u3 - 2 * u2 + u) * span * slope(i) + (-2 * u3 + 3 * u2) * get(b) + (u3 - u2) * span * slope(i + 1);
  };
  const [az, el, far] = keys.map((k) => value((p) => p[k])) as [number, number, number];
  return { az, el, far, to: [0, 1, 2].map((k) => value((p) => p.to[k]!)) as [number, number, number] };
}

/** The barriers are not shown until the lock is told. */
const HIDDEN: Grip = { since: -99, free: 1, strain: 0 };
const REST: Omit<State, 'time'> = { rem: 1, cut: 2, power: 0.12, turned: 0, grip: () => HIDDEN, head: -9, headLevel: 0, wake: 0, blue: 0.5, bounce: 0, awake: 0, ghost: 0, fear: 0, feared: 0, calm: 0 };

export type NeuroWorld = World & { anchor: THREE.Vector3; second: THREE.Vector3; seats?: Seat[] };
type Moment = { time: number; t: number; seconds: number };
type Shot = { poses: Pose[]; state: (m: Moment) => Partial<State>; lens?: (m: Moment) => Partial<World['lens']>; anchor?: THREE.Vector3; second?: THREE.Vector3; shake?: (m: Moment) => number };

/** Each view starts where the last one ended, so the joins between scenes feel like one move. */
function film(shot: Shot): NeuroWorld {
  const body = buildAnatomy();
  const camera = new THREE.PerspectiveCamera(32, 1080 / 1920, 0.1, 140);
  const lens = Object.assign(makeLens(), { blur: 0.32, bloom: 0.62, shafts: 0.4, exposure: 1.12 });
  const look = new THREE.Vector3();
  const halo = new THREE.Vector3();
  return {
    scene: body.scene,
    camera,
    lens,
    anchor: shot.anchor ?? PLACES.pons.clone(),
    second: shot.second ?? PLACES.amygdala.clone(),
    seats: body.locks,
    update(frame, frames) {
      const m: Moment = { time: frame / 30, t: frame / Math.max(1, frames - 1), seconds: frames / 30 };
      const { az, el, far, to } = glide(shot.poses, m.t);
      const jolt = shot.shake?.(m) ?? 0;
      look.set(...to);
      camera.position.set(look.x + Math.sin(az) * Math.cos(el) * far + 0.05 * Math.sin(m.time * 0.9), look.y + Math.sin(el) * far + 0.05 * Math.sin(m.time * 0.7 + 1), look.z + Math.cos(az) * Math.cos(el) * far);
      camera.position.x += jolt * 0.05 * Math.sin(m.time * 67);
      camera.position.y += jolt * 0.05 * Math.cos(m.time * 59);
      camera.lookAt(look);
      camera.updateMatrixWorld(); // project() below must use this frame's view, not the last one drawn
      const s = { ...REST, ...shot.state(m), time: m.time };
      body.set(s);
      body.mood.uKey.value.set(camera.position.x + 2.5, camera.position.y + 5, camera.position.z + 1);
      for (const x of [body.air, body.haze, body.near, body.murk]) x.uniforms.uCentre.value.set(look.x, look.y, look.z);
      // Haze stays behind the subject; near fog and dark wisps drift between it and the camera.
      const back = new THREE.Vector3().subVectors(look, camera.position).normalize();
      body.haze.uniforms.uCentre.value.addScaledVector(back, 4.5);
      body.near.uniforms.uCentre.value.addScaledVector(back, -far * 0.33);
      body.murk.uniforms.uCentre.value.addScaledVector(back, -far * 0.42);
      const wide = far / 10;
      body.haze.uniforms.uSize.value.set(7 * wide + 2, 9 * wide + 2, 5);
      body.haze.uniforms.uWide.value = 4.6 * wide + 1;
      body.near.uniforms.uSize.value.set(4 * wide, 6 * wide, 2 * wide);
      body.near.uniforms.uWide.value = 3.2 * wide;
      body.near.uniforms.uLevel.value = 0.06;
      body.haze.uniforms.uLevel.value = 0.14;
      body.murk.uniforms.uSize.value.set(5.4 * wide, 7.5 * wide, 1.5 * wide);
      body.murk.uniforms.uWide.value = 2.6 * wide;
      body.murk.uniforms.uLevel.value = 0.55;
      halo.copy(look).addScaledVector(camera.up, 0.06 * far).project(camera);
      body.sky.uniforms.uAt.value.set(halo.x * 0.5 + 0.5, halo.y * 0.5 + 0.5);
      body.sky.uniforms.uHalo.value.setRGB(0.1 + 0.12 * Math.min(1, s.fear), 0.055 - 0.035 * Math.min(1, s.fear), 0.34 - 0.16 * Math.min(1, s.fear)).multiplyScalar(0.5);
      lens.focus = far;
      lens.sun.set(look.x - 1.5, look.y + 2.6, look.z - 5);
      Object.assign(lens, shot.lens?.(m));
    },
  };
}
const at = (pose: Omit<Pose, 'at'>, t: number, change: Partial<Pose> = {}): Pose => ({ ...pose, at: t, ...change });

/** 1. A sleeping brain in the dark, slowly approached. */
export const buildAwakening = () =>
  film({
    poses: [at(POSE.wide, 0), at(POSE.brain, 1)],
    state: ({ t }) => ({ rem: 1.15, power: 0.12 + 0.3 * smooth(0.75, 1, t), blue: 0.35, floor: -8.5 }),
    lens: () => ({ bloom: 0.7 }),
  });

/** 2. The near half dissolves and the view dives to the switch of sleep. */
export const buildSwitch = () =>
  film({
    poses: [at(POSE.brain, 0), at(POSE.pons, 0.42, { az: 0.3, far: 5.9, to: [0, -1.2, 0] }), at(POSE.pons, 1)],
    state: ({ t }) => ({ rem: 1.1 - 0.35 * smooth(0.1, 0.5, t), cut: lerp(1.75, -0.45, smooth(0.03, 0.36, t)), power: 0.42 + 0.58 * smooth(0.18, 0.5, t), blue: 0.4, floor: -8.5 }),
    lens: () => ({ bloom: 0.58, shafts: 0.35 }),
    anchor: PLACES.pons.clone().add(new THREE.Vector3(0.2, 0.2, 0.2)),
  });

const CHAIN = [{ t: 0.17, d: 0 }, ...SNAPS.map((t, k) => ({ t, d: nerveAt(k * 2) })), { t: 0.97, d: LEVELS.at(-1)! }];
/** How far down the cord the order to lock has run. It reaches each group just as it shuts. */
export function headAt(t: number) {
  const i = Math.max(0, Math.min(CHAIN.length - 2, CHAIN.findLastIndex((c) => t >= c.t)));
  const [a, b] = [CHAIN[i]!, CHAIN[i + 1]!];
  return t < CHAIN[0]!.t ? -9 : lerp(a.d, b.d, clamp((t - a.t) / (b.t - a.t)));
}
/** 3. The order to lock runs down the cord, and barrier after barrier slams shut. */
export const buildLock = () =>
  film({
    poses: [at(POSE.pons, 0), at(POSE.spine, 0.3, { az: 0.86, far: 6.4, to: [-0.15, -2.75, 0] }), at(POSE.spine, 0.62, { far: 7.0, to: [-0.15, -3.9, 0] }), at(POSE.spine, 1)],
    state: ({ t, time, seconds }) => ({
      rem: 0.75, cut: -0.45, power: 1 - 0.35 * smooth(0.2, 0.5, t), turned: smooth(0.04, 0.2, t),
      head: headAt(t), headLevel: smooth(0.16, 0.2, t) * (1 - smooth(0.93, 0.99, t)), wake: smooth(0.2, 0.4, t),
      blue: 1.1, bounce: 0.35,
      grip: (level) => ({ since: time - snapSecond(level, seconds), free: 1 - smooth(0.05 + level * 0.008, 0.2 + level * 0.012, t), strain: 0 }),
    }),
    shake: ({ time, seconds }) => SNAPS.reduce((s, x) => s + (time > x * seconds ? Math.exp(-(time - x * seconds) * 9) : 0), 0) * 0.5,
    lens: () => ({ bloom: 0.5, shafts: 0.25 }),
    anchor: new THREE.Vector3(),
  });

/** 4. The mind wakes, its orders break on the lock, and the alarm goes off. */
export const buildFear = (poster?: 'shorts' | 'tiktok') => {
  const held = (time: number, seconds: number, t: number): Grip => {
    const beat = (time * 1.9) % 1;
    return { since: 5, free: 0, strain: smooth(HIT, HIT + 0.04, t) * (1 - 0.5 * smooth(0.5, 0.7, t)) * Math.exp(-beat * 4) + 0 * seconds };
  };
  const still = poster === 'tiktok' ? { az: 0.62, el: 0.03, far: 11.9, to: [0.3, -0.62, 0] as const } : { az: 0.62, el: 0.03, far: 11.2, to: [0.05, -0.5, 0] as const };
  return film({
    poses: poster ? [at(still, 0), at(still, 1)] : [at(POSE.spine, 0), at(POSE.climax, 0.17, { az: 0.9, far: 11.6, to: [0, -1.75, 0] }), at(POSE.climax, 0.46, { az: 0.84, far: 11.3, to: [0, -1.65, 0] }), at(POSE.climax, 0.7, { far: 10.0, to: [0.08, -1.3, 0] }), at(POSE.climax, 1)],
    state: ({ t, time, seconds }) => {
      const awake = smooth(0.15, 0.24, t);
      const feared = (t - FEAR) * seconds;
      return {
        rem: 0.75 - 0.5 * awake + 0.2 * smooth(FEAR, FEAR + 0.2, t), cut: lerp(-0.45, 1.8, smooth(0, 0.14, t)), ghost: poster ? 0.5 : 1, power: 0.65 - 0.25 * awake, turned: 1,
        head: 99, wake: 1 - 0.65 * awake, blue: 1.1 + 1.2 * awake * smooth(HIT - 0.08, HIT, t), bounce: 1.3 * smooth(HIT, HIT + 0.05, t),
        awake: awake * (1 + 1.3 * Math.exp(-Math.max(0, t - 0.2) * 20) * step(0.2, t)),
        fear: smooth(FEAR, FEAR + 0.025, t) * (1 + 0.7 * Math.exp(-Math.max(0, feared) * 2.5)), feared,
        grip: () => held(time, seconds, t),
      };
    },
    shake: ({ t, seconds }) => (t > FEAR ? Math.exp(-(t - FEAR) * seconds * 3) * 1.4 : 0),
    lens: ({ t }) => ({ bloom: 0.55 + 0.1 * smooth(FEAR, FEAR + 0.1, t), shafts: 0.35 }),
    anchor: new THREE.Vector3(1.5, 0.62, 0.55),
    second: PLACES.amygdala.clone().add(new THREE.Vector3(0.05, 0, 0.1)),
  });
};
const step = (edge: number, x: number) => (x < edge ? 0 : 1);

/** 5. The barriers let go, the alarm fades, and the whole body rests in the dark. */
export const buildRelease = () =>
  film({
    poses: [at(POSE.climax, 0), at(POSE.hero, 0.72, { far: 16.4, to: [-0.14, -2.7, 0] }), at(POSE.hero, 1)],
    state: ({ t, seconds }) => {
      const calm = smooth(0.06, 0.42, t);
      return {
        rem: 0.45 + 0.4 * calm, cut: 2, ghost: 1 - smooth(0.1, 0.5, t), power: 0.4 - 0.15 * calm, turned: 1 - smooth(0.05, 0.3, t),
        head: 99, wake: 0.35 * (1 - smooth(0.05, 0.3, t)), blue: 1.5 - 0.5 * calm, bounce: 1.3 * (1 - smooth(0.05, 0.15, t)), awake: 1 - 0.55 * calm,
        fear: 1 - smooth(0, 0.3, t), feared: 7 + t * seconds, calm,
        grip: (level) => ({ since: 8, free: smooth(0, 1, (t - FREE - level * 0.012) * seconds / 2.2), strain: 0 }),
        // The spine melts into the dark, which leaves room for the last question.
        floor: lerp(-9.5, -5.2, smooth(0.1, 0.75, t)),
      };
    },
    lens: () => ({ bloom: 0.72, shafts: 0.4 }),
  });

/** Callouts point at the cord front as it passes; this keeps the point at the newest barrier. */
export function pointAtLock(world: NeuroWorld, t: number) {
  // It hops from barrier to barrier, keeping pace with the camera.
  const way = 3.2 * clamp((t - 0.37) / 0.55);
  const level = Math.floor(way) + smooth(0.75, 1, way % 1);
  const [a, b] = [Math.floor(level), Math.ceil(level)].map((i) => world.seats![i * 2]!.p);
  world.anchor.lerpVectors(a!, b!, level % 1);
}
