import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLANE, planeFaults, type PlaneFacts } from '../src/engines/parallax/art-rules.ts';

const facts = (change: Partial<PlaneFacts> = {}): PlaneFacts => ({
  width: 1536, height: 2752, clear: 0.5, solid: 0.45, gap: { left: 0, right: 0, bottom: 0 }, ...change,
});

test('planes are 15% larger than the frame on every side', () => assert.deepEqual(PLANE, { width: 1404, height: 2496 }));
test('a good plane passes', () => assert.deepEqual(planeFaults(facts(), false), []));
test('small images are refused', () => assert.match(planeFaults(facts({ width: 1080 }), false).join(), /at least 1404x2496/));
test('the farthest plane must be opaque', () => {
  assert.match(planeFaults(facts(), true).join(), /fully opaque/);
  assert.deepEqual(planeFaults(facts({ clear: 0, solid: 1 }), true), []);
});
test('nearer planes need transparency and some paint', () => {
  assert.match(planeFaults(facts({ clear: 0, solid: 1 }), false).join(), /no transparent background/);
  assert.match(planeFaults(facts({ clear: 1, solid: 0 }), false).join(), /empty/);
});
test('paint stopping just short of an edge is refused unless allowed', () => {
  const near = facts({ gap: { left: 0.03, right: 0.4, bottom: 0 } });
  assert.match(planeFaults(near, false).join(), /3.0% short of the left edge/);
  assert.deepEqual(planeFaults(near, false, true), []);
});
