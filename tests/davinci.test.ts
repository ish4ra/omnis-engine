import assert from 'node:assert/strict';
import { test } from 'node:test';
import { windDown } from '../src/engines/three/davinci/constellation.ts';
import { gear, gearOutline, meshTurn, pitchRadius } from '../src/engines/three/davinci/gears.ts';

test('a wheel has the teeth it was asked for, and sound geometry', () => {
  const r = pitchRadius(24, 0.1);
  const outside = gearOutline(24, 0.1).map((p) => p.length() > r);
  assert.equal(outside.filter((out, i) => out && !outside.at(i - 1)).length, 24);
  const g = gear({ teeth: 24, module: 0.1, thick: 0.2, spokes: 5 });
  for (const name of ['position', 'normal']) assert.ok([...g.getAttribute(name)!.array].every(Number.isFinite), name);
  g.computeBoundingBox();
  assert.ok(Math.abs(g.boundingBox!.min.z + 0.1) < 1e-6 && Math.abs(g.boundingBox!.max.z - 0.1) < 1e-6);
});

test('where two wheels touch, a tooth always meets a gap', () => {
  const share = (angle: number, teeth: number) => (((angle * teeth) / (Math.PI * 2)) % 1 + 1) % 1;
  for (const [a, b, way] of [[38, 14, 1.05], [18, 34, -2.25], [12, 24, 2.7]] as const)
    for (const turn of [0, 0.31, 2.2, -5]) {
      // Position within a tooth's pitch, seen from each wheel at the touching point.
      const [mine, theirs] = [share(way - turn, a), share(way + Math.PI - meshTurn(turn, a, b, way), b)];
      const sum = (((mine + theirs) % 1) + 1) % 1;
      assert.ok(Math.abs(sum - 0.5) < 1e-6, `${a}/${b} at ${turn}: ${mine} ${theirs}`);
    }
});

test('a wheel that winds down never jumps, turns back or restarts', () => {
  const at = (s: number) => windDown(s, 2, 1, 1.5);
  for (let s = 0; s < 5; s += 0.05) assert.ok(at(s + 0.05) - at(s) > -1e-9 && at(s + 0.05) - at(s) < 0.08);
  assert.equal(at(3), at(9));
});
