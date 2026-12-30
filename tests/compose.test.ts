import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compose } from '../scripts/compose.ts';
import { heartbeatPad } from '../scripts/heartbeat.ts';
import { requiem } from '../scripts/requiem.ts';

for (const [name, make] of [['default bed', compose], ['minimal-heartbeat-pad', heartbeatPad], ['tragic-requiem', requiem]] as const)
  test(`${name} repeats exactly, never clips, and fades at both ends`, () => {
    const [a, b] = [make(10), make(10)];
    assert.deepEqual(a, b);
    for (const side of a) {
      const peak = side.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      assert.ok(peak > 0.05 && peak < 0.9, `peak ${peak}`);
      assert.ok(Math.abs(side[0]!) < 1e-3 && Math.abs(side.at(-1)!) < 1e-3);
    }
  });
