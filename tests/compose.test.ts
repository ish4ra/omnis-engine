import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compose } from '../scripts/compose.ts';

test('the composed bed repeats exactly, never clips, and fades at both ends', () => {
  const [a, b] = [compose(10), compose(10)];
  assert.deepEqual(a, b);
  for (const side of a) {
    const peak = side.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(peak > 0.05 && peak < 0.9, `peak ${peak}`);
    assert.ok(Math.abs(side[0]!) < 1e-3 && Math.abs(side.at(-1)!) < 1e-3);
  }
});
