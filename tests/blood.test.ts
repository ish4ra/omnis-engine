import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellGeometry, cellProfile } from '../src/engines/three/blood/cells.ts';
import { ball, sculpt } from '../src/engines/three/blood/implicit.ts';
import { noise3, stream } from '../src/engines/three/blood/noise.ts';

test('red cells are biconcave discs: thin in the middle, thick near the rim, wide and flat', () => {
  const rim = Math.max(...Array.from({ length: 101 }, (_, i) => cellProfile(i / 100)));
  assert.ok(cellProfile(0) < rim * 0.45, `centre ${cellProfile(0)}, rim ${rim}`);
  const g = cellGeometry();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  assert.ok((max.y - min.y) / (max.x - min.x) < 0.4);
  assert.ok([...g.attributes.normal!.array].every(Number.isFinite));
});
test('noise and random streams repeat exactly and stay in range', () => {
  const [a, b] = [stream(5), stream(5)];
  for (let i = 0; i < 200; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
    assert.ok(Math.abs(noise3(i * 0.37, -i * 0.21, 4)) <= 1);
  }
});
test('a sculpted ball lies on its radius and faces outwards', () => {
  const g = sculpt((x, y, z) => ball(x, y, z, 1), [-1.3, -1.3, -1.3], [1.3, 1.3, 1.3], 0.13);
  const [p, n, index] = [g.attributes.position!, g.attributes.normal!, g.index!];
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.abs(Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) - 1) < 0.03);
    assert.ok(p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i) > 0.9);
  }
  // Every triangle must wind the same way, or the renderer would hide it.
  const v = (k: number) => [p.getX(index.getX(k)), p.getY(index.getX(k)), p.getZ(index.getX(k))] as const;
  for (let k = 0; k < index.count; k += 3) {
    const [a, b, c] = [v(k), v(k + 1), v(k + 2)];
    const [u, w] = [b.map((x, i) => x - a[i]!), c.map((x, i) => x - a[i]!)];
    const face = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
    assert.ok(face.reduce((s, x, i) => s + x * a[i]!, 0) >= -1e-9, `triangle ${k / 3} faces inwards`);
  }
});
