import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeSound } from '../scripts/sfx.ts';
import { SOUNDS } from '../src/plan/schema.ts';

for (const sound of SOUNDS)
  test(`${sound} is audible, stays in range and repeats exactly`, () => {
    const [left, right] = makeSound(sound, 2);
    assert.equal(left.length, 96000);
    const rms = Math.sqrt(left.reduce((s, v) => s + v * v, 0) / left.length);
    assert.ok(rms > 0.01 && [...left, ...right].every((v) => Number.isFinite(v) && Math.abs(v) < 8), `rms ${rms}`);
    assert.deepEqual(makeSound(sound, 0.1)[0], left.slice(0, 4800));
  });
