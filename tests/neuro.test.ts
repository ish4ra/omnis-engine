import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { amygdala, brainstem, cerebellum, core, crease, hemisphere } from '../src/engines/three/neuro/brain.ts';
import { snapShut } from '../src/engines/three/neuro/locks.ts';
import { buildAwakening, buildFear, buildLock, buildRelease, buildSwitch, FEAR, glide, headAt, SNAPS } from '../src/engines/three/neuro/scenes.ts';
import { LEVELS, nerveAt, vertebra } from '../src/engines/three/neuro/spine.ts';
import { cable } from '../src/engines/three/neuro/tracts.ts';

test('every sculpted part has sound geometry', () => {
  for (const [name, g] of Object.entries({ cortex: hemisphere(0.06), cerebellum: cerebellum(), stem: brainstem(), core: core(), amygdala: amygdala(), neck: vertebra(false), back: vertebra(true) })) {
    assert.ok(g.attributes.position!.count > 400, name);
    for (const a of Object.values(g.attributes)) assert.ok([...a.array].every(Number.isFinite), name);
  }
});

test('the cortex has both grooves and crowns', () => {
  const s = Array.from({ length: 400 }, (_, i) => crease(Math.sin(i) * 1.5, Math.cos(i * 1.7), 1 + 0.1 * Math.sin(i * 3.1)));
  assert.ok(Math.max(...s) > 0.9 && Math.min(...s) < 0.2);
});

test('a nerve knows its distance from where the signal starts', () => {
  const { geometry, length } = cable({ points: [0, 1, 2].map((x) => new THREE.Vector3(x, 0, 0)), radius: 0.1, seed: 0, from: 5 });
  const d = [...geometry.attributes.aTrait!.array].filter((_, i) => i % 4 === 0);
  assert.ok(Math.abs(Math.min(...d) - 5) < 1e-6 && Math.abs(Math.max(...d) - 5 - length) < 1e-5);
});

test('the order to lock reaches each group just as its barriers shut, and never runs back', () => {
  SNAPS.forEach((t, k) => assert.ok(Math.abs(headAt(t) - nerveAt(k * 2)) < 1e-9));
  for (let t = 0.2; t < 1; t += 0.01) assert.ok(headAt(t + 0.01) >= headAt(t));
  assert.ok(headAt(1) >= LEVELS.at(-1)! - 1e-9);
  assert.equal(snapShut(-0.1), 0);
  assert.ok(Math.abs(snapShut(2) - 1) < 1e-3);
});

test('the camera passes through its poses', () => {
  const poses = [0, 0.4, 1].map((at, i) => ({ at, az: i, el: 0, far: 5 + i, to: [i, 0, 0] as const }));
  for (const p of poses) assert.ok(Math.abs(glide(poses, p.at).az - p.az) < 1e-9 && Math.abs(glide(poses, p.at).far - p.far) < 1e-9);
});

test('a frame looks the same whichever frames were drawn before it', () => {
  for (const build of [buildAwakening, buildSwitch, buildLock, buildFear, buildRelease]) {
    const world = build();
    const read = (frame: number) => {
      world.update(frame, 300);
      const out: number[] = [...world.camera.position.toArray(), world.lens.focus];
      world.scene.traverse((o) => {
        out.push(...o.scale.toArray(), ...o.rotation.toArray().slice(0, 3).map(Number), Number(o.visible));
        if (o instanceof THREE.InstancedMesh) out.push(...o.instanceMatrix.array);
        const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
        for (const u of Object.values(m?.uniforms ?? {})) out.push(...(typeof u.value === 'number' ? [u.value] : (u.value?.toArray?.() ?? [])));
      });
      return out;
    };
    const first = read(200);
    read(20);
    read(280);
    assert.deepEqual(read(200), first);
  }
});

test('in episode 6 the clicks land on the barriers, and fear on the second sentence', () => {
  const plan = JSON.parse(readFileSync(new URL('../videos/ep06-sleep-paralysis-brain/plan.json', import.meta.url), 'utf8')) as { scenes: { sfx: { sound: string; from?: number }[] }[] };
  assert.deepEqual(plan.scenes[2]!.sfx.filter((s) => s.sound === 'crisp-click').map((s) => s.from), [...SNAPS]);
  const dread = plan.scenes[3]!.sfx.find((s) => s.sound === 'dread-shimmer')!.from!;
  assert.ok(dread < FEAR && dread > FEAR - 0.2);
});
