// The one body that every scene films: brain, brainstem, cord, bones, nerves,
// barriers and air. A scene only says what state it is in.
import * as THREE from 'three';
import { dots, type Look } from '../blood/organic.ts';
import { smooth, stream } from '../blood/noise.ts';
import { amygdala, brainstem, cerebellum, core, hemisphere, PLACES } from './brain.ts';
import { AMBER, CRIMSON, depthOnly, glass, ICE, makeMood } from './glass.ts';
import { makeLocks, type Grip, type Seat } from './locks.ts';
import { backdrop, eruption, fogBank, motes, tendrils } from './mist.ts';
import { boneScale, cordAt, CORD_LENGTH, disc, LEVELS, nerveAt, seat, vertebra } from './spine.ts';
import { makeSwitch } from './switchbox.ts';
import { bundle, cable, pulses, type Strand } from './tracts.ts';

/** How far out along a nerve its barrier sits. */
export const BARRIER = 0.86;
/** Signals travel this far down the nerves each second. */
export const SPEED = 1.5;

export type State = {
  time: number;
  /** Dream waves on the cortex. */
  rem: number;
  /** The near half dissolves in front of this depth. 2 leaves it whole, -0.4 removes it. */
  cut: number;
  /** The switch in the brainstem: power, and how far it has turned to amber. */
  power: number;
  turned: number;
  grip: (level: number) => Grip;
  /** The locking signal: distance reached down the cord, its strength, and the amber glow that stays. */
  head: number;
  headLevel: number;
  wake: number;
  /** Movement signals in the cord and nerves, and how hard they are thrown back. */
  blue: number;
  bounce: number;
  /** Waking light of the prefrontal cortex. */
  awake: number;
  /** How far the near half thins to a clear outline, 0 to 1. */
  ghost: number;
  /** Alarm in the amygdala, seconds since it erupted, and how blue it has calmed. */
  fear: number;
  feared: number;
  calm: number;
  floor?: number;
};

export function buildAnatomy() {
  const mood = makeMood();
  const scene = new THREE.Scene();
  const sky = backdrop(mood);
  const air = motes(mood, 2600, 5);
  const haze = fogBank(mood, 20, 21);
  haze.mesh.renderOrder = -10;
  const near = fogBank(mood, 9, 22);
  near.mesh.renderOrder = 14;
  const murk = fogBank(mood, 10, 23, true);
  murk.mesh.renderOrder = 15;
  murk.uniforms.uTone.value.set('#020208');
  scene.add(sky.mesh, air.mesh, haze.mesh, near.mesh, murk.mesh);

  const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number, parent: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };

  // ---------- inside the brain ----------
  const rnd = stream(404);
  const fibre = (i: number): Strand => {
    const side = i % 2 ? 1 : -1;
    const front = i % 4 < 2;
    const a = front ? (rnd() - 0.5) * 1.5 : 0.5 + rnd() * 4.9;
    const lift = 0.15 + rnd() * 1.2;
    const end = new THREE.Vector3(-0.05 + Math.cos(a) * Math.cos(lift) * 1.5, 0.42 + Math.sin(lift) * 0.92, side * (0.16 + 0.8 * Math.abs(Math.sin(a)) * Math.cos(lift) * 0.8 + rnd() * 0.2));
    const gate = new THREE.Vector3(0.08 + (rnd() - 0.5) * 0.3, -0.02 + rnd() * 0.16, side * (0.34 + rnd() * 0.08));
    const mid = end.clone().lerp(gate, 0.55).add(new THREE.Vector3((rnd() - 0.5) * 0.18, 0.1 + rnd() * 0.12, side * 0.08));
    const foot = new THREE.Vector3(0.05 + (rnd() - 0.5) * 0.1, -0.72, side * (0.1 + rnd() * 0.07));
    return { points: [end, mid, gate, foot, new THREE.Vector3(0.0, -1.1, side * 0.09)], radius: 0.005 + rnd() * 0.008, taper: 0.8, seed: rnd(), kind: front ? 1 : 0, steps: 46, around: 5 };
  };
  const radiation = pulses(mood, { base: '#2E2A8C', pulse: '#8B5CF6', rate: 0.5, speed: 0.9, alpha: 0.4, additive: true });
  radiation.uniforms.uFrontCol!.value.set('#4CC8FF');
  add(bundle(Array.from({ length: 170 }, (_, i) => fibre(i))), radiation, 4);
  const coreGlass = glass(mood, {
    body: '#1E2274', rim: '#7F95FF', alpha: 0.5, rimK: 1.0, sharp: 1.8,
    // Fine fibres wrap every part.
    tune: /* glsl */ `
      float thread = sin((vL.x * 1.3 + vL.y * 1.9 + abs(vL.z) * 2.6) * 52.0 + 2.6 * wob(vL * 4.0));
      fold = 0.72 + 0.28 * thread;
      n = normalize(n + 0.13 * thread * vec3(0.6, 0.7, 0.4));
      glow += vec3(0.10, 0.22, 0.75) * pow(0.5 + 0.5 * thread, 7.0) * 0.75;
      glow += vec3(0.3, 0.7, 1.3) * pow(0.5 + 0.5 * sin(dot(vL, vec3(3.0, 5.0, 2.0)) * 2.2 - uTime * 2.0), 24.0) * (0.3 + 0.7 * smoothstep(0.0, 1.0, thread)) * 0.55;`,
  });
  add(core(), coreGlass, 1);
  const stem = glass(mood, {
    body: '#1D2478', rim: '#8FA8FF', alpha: 0.82, rimK: 1.0, sharp: 1.9, polish: 0.4,
    head: 'uniform float uPower; uniform vec3 uCoreCol;',
    // Crossing fibres band the pons; long ones run down the medulla.
    tune: /* glsl */ `
      float pons = exp(-pow((vL.y + 1.02) / 0.27, 2.0) * 1.4);
      float across = sin(vL.y * 74.0 + 2.0 * wob(vL * 7.0)), down = sin(atan(vL.z, vL.x + 0.25) * 17.0 + wob(vL * 5.0));
      fold = 0.66 + 0.34 * mix(down, across, pons);
      n = normalize(n + 0.2 * mix(vec3(0.0, 0.0, down), vec3(0.0, across, 0.0), pons));
      float beat = 0.82 + 0.18 * sin(uTime * 2.6);
      glow += uCoreCol * uPower * pons * beat * (0.10 + 0.34 * smoothstep(0.2, 1.0, fold));
      // Flecks of current between the bands.
      glow += vec3(0.25, 0.75, 1.3) * uPower * pons * pow(0.5 + 0.5 * sin(vL.z * 38.0 + across * 2.0 - uTime * 3.0), 16.0) * 0.8;`,
    uniforms: { uPower: { value: 0 }, uCoreCol: { value: new THREE.Color(0.55, 0.22, 1.5) } },
  });
  add(brainstem(), stem, 3);
  const little = glass(mood, {
    body: '#20247C', rim: '#8E9BFF', crease: '#3A1FA8', alpha: 0.72, rimK: 0.95, sharp: 2,
    tune: /* glsl */ `
      float leaf = (vL.y + 0.34 * vL.z * vL.z - 0.1 * (vL.x + 1.0) * (vL.x + 1.0)) * 62.0 + 1.6 * wob(vL * 3.1);
      fold = 0.5 + 0.5 * sin(leaf);
      n = normalize(n + vec3(0.0, 0.5 * cos(leaf), 0.0));
      glow += vec3(0.10, 0.06, 0.42) * (1.0 - fold) * 0.5;`,
  });
  add(cerebellum(), little, 5);
  const alarm = glass(mood, { body: '#30206E', rim: '#8EB0FF', alpha: 0.9, rimK: 1, sharp: 1.6 });
  const nuclei = amygdala();
  const almonds = [1, -1].map((side) => {
    const mesh = add(nuclei, alarm, 2);
    mesh.position.copy(PLACES.amygdala).setZ(PLACES.amygdala.z * side);
    mesh.scale.z = side;
    return mesh;
  });

  // ---------- cortex ----------
  const half = hemisphere();
  const shells = [1, -1].map((side) => {
    const shell = glass(mood, { body: '#191C66', rim: '#8C86FF', crease: '#2A1288', alpha: 0.34, rimK: 1.15, sharp: 2.1, folded: true, cutaway: true });
    const depth = add(half, depthOnly(mood, shell.uniforms.uCut!), 7);
    const skin = add(half, shell, 8);
    depth.scale.z = skin.scale.z = side;
    return { shell, depth, skin };
  });
  const box = makeSwitch(mood);
  scene.add(box.group);

  // ---------- cord, bones and nerves ----------
  const line = (off: number, angle: number, radius: number, seed: number): Strand => ({
    points: Array.from({ length: 46 }, (_, i) => {
      const { p, side, front } = cordAt((i / 45) * CORD_LENGTH);
      const a = angle + i * 0.06;
      return p.addScaledVector(front, Math.cos(a) * off).addScaledVector(side, Math.sin(a) * off);
    }),
    radius, seed, steps: 300, around: 6,
  });
  const strands = pulses(mood, { base: '#3A55D8', pulse: ICE, rate: 0.62, speed: SPEED * 1.6, alpha: 0.85 });
  strands.uniforms.uHeadCol!.value.set(AMBER);
  add(bundle(Array.from({ length: 9 }, (_, i) => line(i ? 0.066 : 0, i * 0.785, i ? 0.017 : 0.03, i * 0.137))), strands, 4);
  const sheath = glass(mood, { body: '#1D3A9C', rim: '#7CC4FF', alpha: 0.16, rimK: 0.95, sharp: 1.8, params: { depthWrite: false } });
  add(bundle([{ ...line(0, 0, 0.128, 0), around: 20 }]), sheath, 5);

  const bones = [false, true].map((thoracic) => {
    const rows = LEVELS.map((_, i) => i).filter((i) => i >= 7 === thoracic);
    const mesh = new THREE.InstancedMesh(vertebra(thoracic), glass(mood, {
      body: '#1F3080', rim: '#8FB6FF', alpha: 0.26, rimK: 1.1, sharp: 1.9, instanced: true,
      // The spongy lattice inside living bone.
      tune: /* glsl */ `
        float lace = pow(1.0 - abs(wob(vL * 13.0)), 9.0) + 0.6 * pow(1.0 - abs(wob(vL.zxy * 21.0 + 3.0)), 9.0);
        glow += vec3(0.07, 0.19, 0.5) * lace * 0.85;
        alpha += 0.16 * lace;`,
    }), rows.length);
    mesh.geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(rows.length * 3), 3));
    rows.forEach((i, k) => mesh.setMatrixAt(k, seat(LEVELS[i]!, boneScale(i))));
    mesh.frustumCulled = false;
    mesh.renderOrder = 9;
    scene.add(mesh);
    return { mesh, rows };
  });
  const cushions = new THREE.InstancedMesh(disc(), glass(mood, { body: '#1577A8', rim: '#7FE3FF', alpha: 0.34, rimK: 0.9, sharp: 1.6, instanced: true }), LEVELS.length - 1);
  cushions.geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array((LEVELS.length - 1) * 3).fill(0.05), 3));
  LEVELS.slice(1).forEach((_, i) => cushions.setMatrixAt(i, seat(nerveAt(i), boneScale(i))));
  cushions.renderOrder = 8;
  cushions.frustumCulled = false;
  scene.add(cushions);

  const seats: Seat[] = [];
  const nerves = LEVELS.map((_, i) => {
    const r = stream(1200 + i);
    const { p, down, front } = cordAt(nerveAt(i));
    const parts: Strand[] = [];
    const roots: THREE.BufferGeometry[] = [];
    for (const side of [1, -1]) {
      const spot = (f: number, d: number, z: number) => p.clone().addScaledVector(front, f).addScaledVector(down, d).add(new THREE.Vector3(0, 0, z * side));
      const trunk = [spot(0.02, -0.12, 0.09), spot(0.02, -0.03, 0.26), spot(0.06, 0.04, 0.48), spot(0.13, 0.15, 0.82), spot(0.2, 0.34, 1.2), spot(0.24, 0.6, 1.62)];
      const main = cable({ points: trunk, radius: 0.046, taper: 0.72, seed: r(), steps: 64, around: 9 });
      roots.push(main.geometry);
      const u = BARRIER / main.length;
      seats.push({ p: main.curve.getPointAt(u), along: main.curve.getTangentAt(u), level: i, turn: r() * 2 });
      // Past the last bend it frays into branches that reach for the muscles.
      for (let k = 0; k < 4; k++) {
        const s = (k - 1.5) * 0.3 + (r() - 0.5) * 0.16;
        parts.push({ points: [trunk[4]!, trunk[5]!.clone().add(new THREE.Vector3(s * 0.3, -0.02, 0)), spot(0.22 + s * 0.7, 0.98 + 0.1 * r(), 2.0 + 0.2 * r()), spot(0.2 + s * 1.3, 1.45 + 0.3 * r(), 2.35 + 0.5 * r())], radius: 0.024, taper: 0.3, from: main.length * 0.77, seed: 0, steps: 40, around: 6 });
      }
    }
    const material = pulses(mood, { base: '#3D6BE0', pulse: ICE, rate: 0.95, speed: SPEED, alpha: 0.72 });
    material.uniforms.uStop!.value = BARRIER;
    roots.forEach((g) => add(g, material, 6));
    add(bundle(parts), material, 6);
    return material;
  });
  const locks = makeLocks(mood, seats);
  scene.add(locks.group);
  const light = dots({ uFogD: mood.uFogD, uTime: mood.uTime } as unknown as Look, locks.sparks + 8);
  light.points.renderOrder = 13;
  scene.add(light.points);

  // ---------- the dream that gets out ----------
  const origins = almonds.map((a) => a.position.clone());
  const ropes = tendrils(mood, origins, 34, 88);
  const dust = eruption(mood, origins, 1900, 89);
  scene.add(ropes.mesh, dust.mesh);

  const spots = mood.uSpot.value;
  const tints = mood.uSpotCol.value;
  const ice = new THREE.Color(ICE);
  const red = new THREE.Color(CRIMSON);
  const [ember, flame] = [new THREE.Color('#7A0210'), new THREE.Color('#FF2A2A')] as const;
  spots[0]!.set(1.5, 0.55, 0.5, 0.82);
  spots[1]!.set(1.5, 0.55, -0.5, 0.82);
  spots[2]!.set(PLACES.amygdala.x, PLACES.amygdala.y, 0.62, 0.72);
  spots[3]!.set(PLACES.amygdala.x, PLACES.amygdala.y, -0.62, 0.72);
  spots[4]!.set(PLACES.pons.x, PLACES.pons.y, 0, 0.75);

  return {
    mood, scene, sky, air, haze, near, murk, locks: seats,
    set(s: State) {
      const t = s.time;
      mood.uTime.value = t;
      mood.uRem.value = s.rem;
      mood.uFloor.value = s.floor ?? -40;
      const beat = 0.5 + 0.5 * Math.sin(t * 5.2);
      shells[0]!.shell.uniforms.uCut!.value = s.cut;
      shells[0]!.shell.uniforms.uAlpha!.value = 0.34 * (1 - 0.85 * s.ghost);
      shells[0]!.shell.uniforms.uShow!.value = 1 - 0.45 * s.ghost;
      shells[0]!.depth.visible = shells[0]!.skin.visible = s.cut > -0.35;

      box.update(t, s.power, s.turned);
      stem.uniforms.uPower!.value = 0.35 + s.power * 1.1;
      stem.uniforms.uCoreCol!.value.setRGB(0.55 + 1.0 * s.turned, 0.22 + 0.42 * s.turned, 1.5 - 1.42 * s.turned);
      tints[4]!.setRGB(0.3 + 0.7 * s.turned, 0.12 + 0.3 * s.turned, 1.0 - 0.95 * s.turned).multiplyScalar(0.28 * s.power);

      const quiet = 1 - 0.72 * Math.min(1, s.fear);
      radiation.uniforms.uLevel!.value = (0.15 + 0.5 * s.rem) * quiet;
      radiation.uniforms.uAlpha!.value = 0.4 * quiet;
      radiation.uniforms.uFront!.value = 0.7 * s.awake * (0.35 + 0.65 * quiet);
      const wake = s.awake * (0.78 + 0.22 * beat);
      tints[0]!.copy(ice).multiplyScalar((1.0 + 0.5 * Math.min(1, s.fear)) * wake);
      tints[1]!.copy(ice).multiplyScalar((1.0 + 0.5 * Math.min(1, s.fear)) * wake);

      const throb = s.fear * (0.8 + 0.2 * Math.sin(t * 9.4) ** 2);
      alarm.uniforms.uGlow!.value.setRGB(0.05 + 1.15 * throb, 0.03 * (1 - Math.min(1, throb)) + 0.25 * s.calm, 0.16 * (1 - Math.min(1, s.fear)) + 0.95 * s.calm);
      // Body and edge turn red as well, or the blue glass would make it pink.
      const redden = Math.min(1, s.fear);
      alarm.uniforms.uBody!.value.set('#30206E').lerp(ember, redden);
      alarm.uniforms.uRim!.value.set('#8EB0FF').lerp(flame, redden);
      almonds.forEach((m, i) => {
        const k = 1 + 0.16 * throb;
        m.scale.set(k, k, k * (i ? -1 : 1));
      });
      for (const i of [2, 3]) tints[i]!.copy(red).multiplyScalar(0.34 * throb).add(ice.clone().multiplyScalar(0.14 * s.calm));
      ropes.uniforms.uGrow.value = 1.25 * smooth(0, 2.6, s.feared);
      ropes.uniforms.uLevel.value = Math.min(1, 0.72 * s.fear);
      ropes.mesh.visible = dust.mesh.visible = s.fear > 0.01 && s.feared > 0;
      dust.uniforms.uAge.value = s.feared;
      dust.uniforms.uLevel.value = Math.min(1.2, s.fear);
      air.uniforms.uWarm.value = 0.42 * s.fear;

      const cord = strands.uniforms;
      [cord.uLevel!.value, cord.uHead!.value, cord.uHeadLevel!.value, cord.uWake!.value] = [s.blue * 0.9 * (1 - 0.8 * s.wake * (1 - s.bounce * 0.5)), s.head, s.headLevel, s.wake];
      nerves.forEach((m, i) => {
        const g = s.grip(i);
        const u = m.uniforms;
        const held = smooth(0, 0.2, g.since) * (1 - smooth(0, 0.3, g.free));
        u.uLevel!.value = s.blue;
        u.uShutAt!.value = g.free > 0.25 || g.since < -50 ? 1e6 : t - g.since;
        u.uBounce!.value = s.bounce * held;
        u.uJam!.value = s.blue * held * (0.5 + 0.9 * s.bounce);
      });
      for (const { mesh, rows } of bones) {
        const lit = mesh.geometry.attributes.aLit!;
        rows.forEach((i, k) => {
          const g = s.grip(i);
          const hot = g.since > 0 ? (0.05 + 0.75 * Math.exp(-g.since * 2.6)) * (1 - smooth(0, 0.6, g.free)) : 0;
          const pass = s.headLevel * 0.35 * Math.exp(-((LEVELS[i]! - s.head) ** 2) * 3);
          lit.setXYZ(k, 0.02 + hot + pass, 0.045 + hot * 0.5 + pass * 0.5, 0.11 + hot * 0.06);
        });
        lit.needsUpdate = true;
      }
      locks.update(s.grip, t, (i, p, c, size) => light.set(i, p.x, p.y, p.z, c.r, c.g, c.b, size));
      sheath.uniforms.uGlow!.value.setRGB(0.16 * s.wake, 0.055 * s.wake, 0);
      const top = cordAt(Math.max(0, s.head)).p;
      light.set(locks.sparks, top.x, top.y, top.z, 2.6 * s.headLevel, 1.4 * s.headLevel, 0.25 * s.headLevel, 0.7);
      origins.forEach((o, i) => light.set(locks.sparks + 1 + i, o.x, o.y, o.z, 0.55 * throb, 0.012 * throb, 0.04 * throb, 1.9));
      light.set(locks.sparks + 3, PLACES.pons.x, PLACES.pons.y, 0.1, (0.03 + 0.14 * s.turned) * s.power, 0.045 * s.power, (0.15 - 0.14 * s.turned) * s.power, 1.5);
      for (let i = 4; i < 8; i++) light.set(locks.sparks + i, 0, 0, 0, 0, 0, 0, 0.01);
      light.flush();
      haze.uniforms.uTone.value.setRGB(0.3 + 0.55 * s.fear, 0.16 - 0.08 * s.fear, 0.9 - 0.4 * s.fear);
      near.uniforms.uTone.value.copy(haze.uniforms.uTone.value);
    },
  };
}
